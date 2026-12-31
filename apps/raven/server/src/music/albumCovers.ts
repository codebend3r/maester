import { dirname, join } from 'node:path'
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common'
import {
  ALBUM_COVER_WIDTHS,
  type AlbumCoverWidth,
  POSTER_OWN_WIDTH,
  POSTER_WIDTHS,
  albumCoverWidthFrom,
} from '@raven/core'
import { ImageCache, type ImageWidth } from '@/metadata/imageCache'
import { firstImage, listFolder } from '@/metadata/localAssets'
import { MediaIndex } from '@/media/mediaIndex'
import { mapWithConcurrency } from '@/work/concurrency'
import { archiveImageOf } from '@/music/coverArtArchive'
import { albumFolderOf } from '@/music/filing'
import { fileStampOf } from '@/music/fileStamp'
import {
  COVER_SOURCES,
  type AlbumCover,
  type CoverFile,
  MusicCoverStore,
} from '@/music/musicCoverStore'
import { MusicRepository } from '@/music/musicRepository'

// Files tried for a picture of their own when an album's cover failed: each read is a probe over the network share, and an album's files embed one picture or none.
const EMBEDDED_RETRIES = 3
const COVER_STEMS = ['cover', 'folder', 'front', 'album', 'artwork', 'albumart'] as const

// A width an album's cover is kept at: a poster's, or the large one its page shows.
type CoverWidth = ImageWidth | AlbumCoverWidth

type AlbumCoversPathOfProps = { id: number; version: string; width: CoverWidth }
type AlbumCoversReadProps = { id: number; cover: AlbumCover; width: CoverWidth }
type AlbumCoversTryProps = { id: number; covers: readonly AlbumCover[]; width: CoverWidth }

/**
 * The width an album's cover is served at: its own, or the one `asked`
 * names in `?w=`, a poster's or the large one. Any other width is refused.
 */
export const albumCoverWidth = (asked: unknown): AlbumCoverWidth => {
  if (asked === undefined) return POSTER_OWN_WIDTH
  const width = albumCoverWidthFrom(asked)
  if (width === null) {
    throw new BadRequestException(`w must be one of ${ALBUM_COVER_WIDTHS.join(', ')}`)
  }
  return width
}

// How long after the server starts the covers are made ahead, so the start itself is not slowed.
const WARM_DELAY_MS = 20_000

// Covers made at once: each is a fetch from the archive or a read over the network share, then a scale.
const WARM_CONCURRENCY = 3

@Injectable()
export class AlbumCovers implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AlbumCovers.name)
  private warming: NodeJS.Timeout | null = null

  constructor(
    @Inject(MusicRepository) private readonly music: MusicRepository,
    @Inject(MusicCoverStore) private readonly covers: MusicCoverStore,
    @Inject(MediaIndex) private readonly index: MediaIndex,
    @Inject(ImageCache) private readonly images: ImageCache,
  ) {}

  onApplicationBootstrap(): void {
    this.warming = setTimeout(() => {
      this.warm().catch((error: unknown) =>
        this.logger.warn(`Could not make covers ahead: ${String(error)}`),
      )
    }, WARM_DELAY_MS)
    this.warming.unref()
  }

  onModuleDestroy(): void {
    if (this.warming) clearTimeout(this.warming)
  }

  /**
   * Makes every album's cover at each of a poster's widths, so the first time
   * a page lists them they are already on disk. The large one, which only a
   * dense screen or a cover shown large asks for, and one that cannot be made
   * are left for the request that wants them. How many albums were warmed.
   */
  async warm(): Promise<number> {
    const albums = this.covers.coverVersions()
    const done = await mapWithConcurrency({
      items: albums,
      limit: WARM_CONCURRENCY,
      fn: async ({ id, version }) => {
        const paths = await Promise.all(
          POSTER_WIDTHS.map((width) => this.pathOf({ id, version, width })),
        )
        return paths.every((path) => path !== null)
      },
    })
    const warmed = done.filter(Boolean).length
    this.logger.log(`Made the covers of ${warmed} of ${albums.length} albums ahead of a request`)
    return warmed
  }

  // Every picture in a folder that is named as a cover is, the likeliest name first.
  async folderCovers(folder: string): Promise<AlbumCover[]> {
    const names = await listFolder(folder)
    return COVER_STEMS.flatMap((stem) => {
      const name = firstImage({ names, stems: [stem] })
      return name === null ? [] : [{ source: COVER_SOURCES.file, ref: join(folder, name) }]
    })
  }

  async inFolder(folder: string): Promise<string | null> {
    return (await this.folderCovers(folder))[0]?.ref ?? null
  }

  // The pictures named as covers in the album folder of each of an album's files and in the folder it sits in.
  async coversBeside(files: readonly CoverFile[]): Promise<AlbumCover[]> {
    const folders = [...new Set(files.flatMap(({ path }) => [albumFolderOf(path), dirname(path)]))]
    return (await Promise.all(folders.map((folder) => this.folderCovers(folder)))).flat()
  }

  // The file a local cover is read from: the picture itself, or the track that embeds it; null for an archive cover, or once that track is gone.
  localPathOf(cover: AlbumCover): string | null {
    if (cover.source === COVER_SOURCES.file) return cover.ref
    if (cover.source === COVER_SOURCES.embedded) {
      return this.index.fileOf(Number(cover.ref))?.path ?? null
    }
    return null
  }

  // A local cover with its file's stamp, as an album's row stores it.
  async stamped(cover: AlbumCover): Promise<AlbumCover> {
    const path = this.localPathOf(cover)
    return { ...cover, stamp: path === null ? '' : await fileStampOf(path) }
  }

  private async read({ id, cover, width }: AlbumCoversReadProps): Promise<string | null> {
    switch (cover.source) {
      case COVER_SOURCES.embedded:
      case COVER_SOURCES.file: {
        const source = this.localPathOf(cover)
        return source === null ? null : this.images.album({ albumId: id, source, width })
      }
      case COVER_SOURCES.coverArtArchive: {
        // A cover picked from the archive names one picture, read as uploaded; a bare release id names its main front.
        const picked = archiveImageOf(cover.ref)
        if (picked !== null) {
          const original = await this.images.coverArtImage({ image: picked })
          return original === null
            ? null
            : this.images.album({ albumId: id, source: original, width })
        }
        const group = this.covers.releaseGroupOf(id)
        const fetched =
          (await this.images.coverArt(cover.ref)) ??
          (group === null ? null : await this.images.releaseGroupCoverArt(group))
        return fetched === null ? null : this.images.album({ albumId: id, source: fetched, width })
      }
      default: {
        const unknown: never = cover.source
        return unknown
      }
    }
  }

  private async tryCovers({ id, covers, width }: AlbumCoversTryProps): Promise<string | null> {
    const [cover, ...rest] = covers
    if (!cover) return null
    const result = await this.read({ id, cover, width })
    if (result === null) return this.tryCovers({ id, covers: rest, width })
    // A cover a rematch or an owner picked stays the album's, though another is served while it cannot be read.
    if (cover.source !== COVER_SOURCES.coverArtArchive && !this.covers.isHeld(id)) {
      this.covers.setCover({ id, cover: await this.stamped(cover) })
    }
    return result
  }

  // A failed local image must not hide healthy artwork elsewhere in the album.
  async pathOf({ id, version, width }: AlbumCoversPathOfProps): Promise<string | null> {
    const cover = this.covers.cover({ id, version })
    if (cover === null) return null
    const selected = await this.read({ id, cover, width })
    if (selected !== null) return selected
    const files = this.covers.coverFiles(id)
    const local = await this.coversBeside(files)
    const embedded = files
      .slice(0, EMBEDDED_RETRIES)
      .map((file) => ({ source: COVER_SOURCES.embedded, ref: String(file.id) }))
    const mbid = this.music.album({ id })?.mbid ?? null
    const archive = mbid === null ? [] : [{ source: COVER_SOURCES.coverArtArchive, ref: mbid }]
    const alternatives = [...local, ...archive, ...embedded].filter(
      (candidate) => candidate.source !== cover.source || candidate.ref !== cover.ref,
    )
    return this.tryCovers({ id, covers: alternatives, width })
  }
}
