import { HEADERS, CONTENT_TYPES } from '@shared/server'
import { createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { rename, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { Inject, Injectable, Logger } from '@nestjs/common'
import {
  type AlbumCoverWidth,
  BACKDROP_OWN_WIDTH,
  isMbid,
  type ItemImageKind,
  POSTER_OWN_WIDTH,
  POSTER_WIDTHS,
  type PosterWidth,
} from '@raven/core'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { temporary } from '@/fileNames'
import { imageScaleArgs } from '@/ffmpeg/args'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import { RAVEN_CONTENT_TYPES } from '@/http'
import { OUTBOUND_FETCH, type OutboundFetch } from '@/outboundFetch'
import { TMDB_IMAGE_PATH } from '@/metadata/tmdbShapes'
import {
  ARCHIVE_ADDRESSES,
  ARCHIVE_EXTENSIONS,
  type ArchiveImageRef,
  archiveFileStem,
  coverArtRequest,
} from '@/music/coverArtArchive'
import { createOnce } from '@/once'
import { type Gate, createGate } from '@/work/concurrency'
import { removeFiles } from '@/fileSweep'

// What a picture is for: an item's, or a person's photo.
export type ImageUse = ItemImageKind | 'photo'

/**
 * The width each use is served at unless a narrower poster is asked for.
 * TMDB names its sizes by width (`w500`), and pictures beside the media are
 * scaled to the same widths, so both look alike.
 */
export const IMAGE_WIDTHS = {
  poster: POSTER_OWN_WIDTH,
  backdrop: BACKDROP_OWN_WIDTH,
  photo: 185,
  still: 300,
  logo: 500,
} as const satisfies Record<ImageUse, number>

// Every width a picture is kept at: each use's own, and the narrower ones a poster comes in.
export type ImageWidth = (typeof IMAGE_WIDTHS)[ImageUse] | PosterWidth

const KEPT_WIDTHS: readonly ImageWidth[] = [
  ...new Set<ImageWidth>([...Object.values(IMAGE_WIDTHS), ...POSTER_WIDTHS]),
]

const TIMEOUT_MS = 10_000

// An archive picture as uploaded is a scan of many megabytes, from a slow host.
const ORIGINAL_TIMEOUT_MS = 120_000

// What an owner's options for an album's cover are scaled under, apart from the cover it wears.
const OPTION_MARK = 'option-'

type FileInsideProps = { dir: string; name: string }

/**
 * `name` as a file in `dir`, or null when it would land anywhere else. The
 * routes check what they are given before it reaches here, so this is the
 * cache's own guard against a name that climbs out of its folder.
 */
const fileInside = ({ dir, name }: FileInsideProps): string | null => {
  const folder = resolve(dir)
  const path = resolve(folder, name)
  return path.startsWith(`${folder}${sep}`) ? path : null
}

const exists = async (path: string): Promise<boolean> =>
  stat(path).then(
    (info) => info.isFile() && info.size > 0,
    () => false,
  )

export const contentTypeOf = (path: string): string =>
  path.toLowerCase().endsWith('.png') ? CONTENT_TYPES.png : CONTENT_TYPES.jpeg

type ImageCacheWarnOnceProps = { key: string; message: string }

type ImageCacheTmdbProps = { path: string; width: ImageWidth }

type ImageCacheDownloadedProps = {
  // The folder the picture is kept in; it exists.
  dir: string
  // The picture's file name in `dir`.
  name: string
  url: string
  // What the picture is, for the warning when it cannot be had.
  what: string
  // How `url` is asked for: TMDB's plainly, the Cover Art Archive's under its one limit and naming Raven.
  ask: (url: string) => Promise<Response>
}

type ImageCacheCoverArtImageProps = {
  image: ArchiveImageRef
  // Whether the archive's 500 pixel copy is wanted, for an option an owner is shown, not the picture as uploaded.
  isPreview?: boolean
}

type ImageCacheLocalProps = {
  itemId: number
  kind: ItemImageKind
  source: string
  width: ImageWidth
}

type ImageCacheArtistProps = { artistId: number; source: string }

type ImageCacheAlbumProps = {
  albumId: number
  // The file the cover is read from: the one that embeds it, or the picture itself.
  source: string
  width: ImageWidth | AlbumCoverWidth
  // Whether it is an option an owner is shown, kept apart from the cover the album wears.
  isPreview?: boolean
}

type ImageCacheScaledProps = {
  dir: (typeof SCALED_DIRS)[keyof typeof SCALED_DIRS]
  // What names the picture's owner in the file name, up to the mtime: `<item>-<kind>-`, `<album>-`.
  prefix: string
  source: string
  width: ImageWidth | AlbumCoverWidth
  // Whether scales of other sources under the prefix stay: an album's options sit side by side.
  shouldKeepOthers?: boolean
}

type ImageCacheSweepProps = {
  tmdbPaths: ReadonlySet<string>
  itemIds: ReadonlySet<number>
  albumIds: ReadonlySet<number>
  // What names the archive pictures albums still show: a release's or a group's id, or `<release id>-<file id>`.
  coverArtIds: ReadonlySet<string>
}

// The folders under `images/` that hold pictures scaled from files beside or inside the media.
const SCALED_DIRS = { local: 'local', albums: 'albums' } as const

// The item or album a scale belongs to: what its file name starts with, before the mtime.
const ownerOf = (file: string): number => Number(file.split('-')[0])

// The folder under `images/` that holds the Cover Art Archive's covers as fetched, named by release id.
const COVER_ART_DIR = 'cover-art'

// Where TMDB's pictures are kept, a folder for each width.
const TMDB_DIR = 'tmdb'
const ARTIST_DIR = 'artists'

/**
 * Posters, backdrops, photos and stills on disk beside the thumbnails, each
 * at the widths it is asked for. TMDB's files sit under
 * `images/tmdb/w<width>/`, shared by every item and person that uses them;
 * pictures beside the media are scaled once per width with ffmpeg into
 * `images/local/<item>-<kind>-<mtime>-<width>.jpg`. Either is fetched or
 * made on first use, and two requests for the same one share the work.
 */
@Injectable()
export class ImageCache {
  private readonly logger = new Logger(ImageCache.name)
  private readonly root: string
  private readonly working = createOnce<string | null>()
  private readonly downloads: Gate = createGate({ limit: 4 })
  /**
   * Scaling takes CPU the server shares with transcodes, and matching a
   * library of pictures beside its media asks for three widths of each.
   */
  private readonly scales: Gate = createGate({ limit: 2 })
  private readonly warned = new Set<string>()

  constructor(
    @Inject(SERVER_CONFIG) config: ServerConfig,
    @Inject(OUTBOUND_FETCH) private readonly fetch: OutboundFetch,
    @Inject(FfmpegService) private readonly ffmpeg: FfmpegService,
  ) {
    this.root = join(config.dataDir, 'images')
    KEPT_WIDTHS.forEach((width) =>
      mkdirSync(join(this.root, TMDB_DIR, `w${width}`), { recursive: true }),
    )
    const scaled: readonly string[] = [...Object.values(SCALED_DIRS), COVER_ART_DIR, ARTIST_DIR]
    scaled.forEach((dir) => mkdirSync(join(this.root, dir), { recursive: true }))
  }

  // Poster warming outlives a match, so shutdown must wait for its queued writes too.
  async onModuleDestroy(): Promise<void> {
    await this.working.settled()
  }

  private warnOnce({ key, message }: ImageCacheWarnOnceProps): void {
    if (this.warned.has(key)) return
    this.warned.add(key)
    this.logger.warn(message)
  }

  // A TMDB picture's cached file at `width`, downloaded on first use; null when TMDB cannot serve it.
  tmdb({ path, width }: ImageCacheTmdbProps): Promise<string | null> {
    if (!TMDB_IMAGE_PATH.test(path)) return Promise.resolve(null)
    const size = `w${width}`
    return this.downloaded({
      dir: join(this.root, TMDB_DIR, size),
      name: path.slice(1),
      url: `https://image.tmdb.org/t/p/${size}${path}`,
      what: `${size}${path}`,
      ask: (url) => this.askPlainly(url),
    })
  }

  /**
   * The Cover Art Archive's front cover of a release, at its 500 pixel
   * size, downloaded on first use; null when the archive has none. The
   * album's narrower covers are scaled from it.
   */
  coverArt(mbid: string): Promise<string | null> {
    if (!isMbid(mbid)) return Promise.resolve(null)
    return this.downloaded({
      dir: join(this.root, COVER_ART_DIR),
      name: `${mbid}.jpg`,
      url: ARCHIVE_ADDRESSES.front(mbid),
      what: `the cover of release ${mbid}`,
      ask: this.askArchive(TIMEOUT_MS),
    })
  }

  /**
   * One picture the Cover Art Archive holds of a release, as it was
   * uploaded, which a cover picked from the archive is scaled from, or at
   * 500 pixels for an option an owner is shown. Downloaded on first use and
   * kept as `<release>-<file id>.<format>`; null when the archive cannot
   * serve it.
   */
  coverArtImage({
    image,
    isPreview = false,
  }: ImageCacheCoverArtImageProps): Promise<string | null> {
    if (!isMbid(image.release)) return Promise.resolve(null)
    const stem = archiveFileStem(image)
    return this.downloaded({
      dir: join(this.root, COVER_ART_DIR),
      name: isPreview ? `${stem}-500.${ARCHIVE_EXTENSIONS.jpg}` : `${stem}.${image.extension}`,
      url: isPreview ? ARCHIVE_ADDRESSES.preview(image) : ARCHIVE_ADDRESSES.original(image),
      what: `picture ${image.id} of release ${image.release}`,
      ask: this.askArchive(isPreview ? TIMEOUT_MS : ORIGINAL_TIMEOUT_MS),
    })
  }

  /**
   * The Cover Art Archive's front cover of a release group, the cover any of
   * its releases is known by, for a release the archive has no art for.
   * Fetched like a release's, and kept beside it under the group's id.
   */
  releaseGroupCoverArt(mbid: string): Promise<string | null> {
    if (!isMbid(mbid)) return Promise.resolve(null)
    return this.downloaded({
      dir: join(this.root, COVER_ART_DIR),
      name: `${mbid}.jpg`,
      url: ARCHIVE_ADDRESSES.groupFront(mbid),
      what: `the cover of release group ${mbid}`,
      ask: this.askArchive(TIMEOUT_MS),
    })
  }

  // How any other host is asked for a picture.
  private askPlainly(url: string): Promise<Response> {
    return this.fetch({
      url,
      init: {
        headers: { [HEADERS.accept]: RAVEN_CONTENT_TYPES.anyImage },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    })
  }

  // How the Cover Art Archive is asked for a picture, waiting up to `timeoutMs`.
  private askArchive(timeoutMs: number): ImageCacheDownloadedProps['ask'] {
    return (url) =>
      coverArtRequest({ fetch: this.fetch, url, accept: RAVEN_CONTENT_TYPES.anyImage, timeoutMs })
  }

  // A picture fetched from `url` into `dir` once; null when it cannot be had, warned of once.
  private downloaded({
    dir,
    name,
    url,
    what,
    ask,
  }: ImageCacheDownloadedProps): Promise<string | null> {
    const target = fileInside({ dir, name })
    if (target == null) return Promise.resolve(null)
    return this.working.run({
      key: target,
      make: async () => {
        if (await exists(target)) return target
        return this.downloads.run(async () => {
          const response = await ask(url).catch(() => null)
          if (!response?.ok) {
            this.warnOnce({ key: url, message: `Could not fetch ${what}` })
            return null
          }
          const temp = temporary({ dir, extension: target.endsWith('.png') ? 'png' : 'jpg' })
          try {
            await writeFile(temp, Buffer.from(await response.arrayBuffer()))
            await rename(temp, target)
            return target
          } catch (error) {
            await rm(temp, { force: true })
            this.warnOnce({ key: url, message: `Could not cache ${what}: ${String(error)}` })
            return null
          }
        })
      },
    })
  }

  // An artist photo from Wikimedia Commons, fanart.tv or TheAudioDB, cached once as it is served.
  artist({ artistId, source }: ImageCacheArtistProps): Promise<string | null> {
    const identity = createHash('sha256').update(source).digest('hex').slice(0, 12)
    return this.downloaded({
      dir: join(this.root, ARTIST_DIR),
      name: `${artistId}-${identity}.jpg`,
      url: source,
      what: `the photo of artist ${artistId}`,
      ask: (url) => this.askPlainly(url),
    })
  }

  // A picture beside the media, scaled once to `width`; null when it is gone or will not decode.
  local({ itemId, kind, source, width }: ImageCacheLocalProps): Promise<string | null> {
    return this.scaled({ dir: SCALED_DIRS.local, prefix: `${itemId}-${kind}-`, source, width })
  }

  /**
   * A poster beside one split card's own files, scaled once to `width`. Its
   * name carries the file's identity before the kind, so a title's own
   * picture and its other cards' never clear each other's scales away.
   */
  card({ itemId, kind, source, width }: ImageCacheLocalProps): Promise<string | null> {
    const identity = createHash('sha256').update(source).digest('hex').slice(0, 12)
    return this.scaled({
      dir: SCALED_DIRS.local,
      prefix: `${itemId}-card-${identity}-${kind}-`,
      source,
      width,
    })
  }

  /**
   * An album's cover, scaled once to `width` from the file that holds it:
   * the picture in its folder, or a track that embeds one, whose attached
   * picture is the one frame ffmpeg reads off it. Null when the file is
   * gone or will not decode. An option an owner is shown is scaled the same
   * way under a name of its own, so it never displaces the cover worn.
   */
  album({
    albumId,
    source,
    width,
    isPreview = false,
  }: ImageCacheAlbumProps): Promise<string | null> {
    return this.scaled({
      dir: SCALED_DIRS.albums,
      prefix: isPreview ? `${albumId}-${OPTION_MARK}` : `${albumId}-`,
      source,
      width,
      shouldKeepOthers: isPreview,
    })
  }

  /**
   * A picture scaled from `source` into `dir` as `<prefix><source hash>-<mtime>-<width>.jpg`,
   * made once; scales of the file before it changed go when a new one is made.
   */
  private scaled({
    dir: name,
    prefix,
    source,
    width,
    shouldKeepOthers = false,
  }: ImageCacheScaledProps): Promise<string | null> {
    const dir = join(this.root, name)
    // Every file a scale reads or writes starts with the owner's prefix, so one check covers them all.
    const owner = fileInside({ dir, name: prefix })
    if (owner == null) return Promise.resolve(null)
    return this.working.run({
      key: `${name}/${prefix}${source}/${width}`,
      make: async () => {
        const info = await stat(source).catch(() => null)
        if (!info?.isFile()) return null
        const identity = createHash('sha256').update(source).digest('hex').slice(0, 12)
        const mtime = Math.round(info.mtimeMs)
        const current = `${prefix}${identity}-${mtime}-`
        const target = `${owner}${identity}-${mtime}-${width}.jpg`
        if (await exists(target)) return target
        /**
         * A scale made before the name carried the source's identity is the same picture
         * (it names the same mtime), so it moves to its new name instead of being made again.
         */
        const legacy = `${owner}${mtime}-${width}.jpg`
        if (
          await rename(legacy, target).then(
            () => true,
            () => false,
          )
        )
          return target
        const temp = temporary({ dir, extension: 'jpg' })
        try {
          await this.scales.run(() =>
            this.ffmpeg.exec({ args: imageScaleArgs({ input: source, output: temp, width }) }),
          )
          if (!(await exists(temp))) throw new Error('ffmpeg wrote nothing')
          await rename(temp, target)
        } catch (error) {
          await rm(temp, { force: true })
          this.warnOnce({
            key: source,
            message: `Could not read the image ${source}: ${String(error)}`,
          })
          return null
        }
        if (shouldKeepOthers) return target
        // Scales of the picture before it changed, at any width, and any named before widths were.
        await removeFiles({
          dir,
          isGone: (file) => file.startsWith(prefix) && !file.startsWith(current),
        })
        return target
      },
    })
  }

  /**
   * Removes cached pictures nothing points at any more: TMDB files no item
   * or person uses, scales of items and albums that are gone, the options
   * an owner was shown for a cover, and archive pictures no album wears.
   */
  async sweep({ tmdbPaths, itemIds, albumIds, coverArtIds }: ImageCacheSweepProps): Promise<void> {
    const tmdb = KEPT_WIDTHS.map((width) => ({
      dir: join(this.root, TMDB_DIR, `w${width}`),
      isKept: (name: string) => tmdbPaths.has(`/${name}`),
    }))
    const scaled = [
      {
        dir: join(this.root, SCALED_DIRS.local),
        isKept: (file: string) => itemIds.has(ownerOf(file)),
      },
      {
        dir: join(this.root, SCALED_DIRS.albums),
        isKept: (file: string) => albumIds.has(ownerOf(file)) && !file.includes(`-${OPTION_MARK}`),
      },
      {
        dir: join(this.root, COVER_ART_DIR),
        isKept: (file: string) => coverArtIds.has(file.replace(/\.(?:jpg|png)$/, '')),
      },
    ]
    await Promise.all(
      [...tmdb, ...scaled].map(({ dir, isKept }) =>
        removeFiles({ dir, isGone: (file) => !file.startsWith('.') && !isKept(file) }),
      ),
    )
  }
}
