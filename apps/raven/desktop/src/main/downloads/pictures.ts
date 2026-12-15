import {
  artworkOfMedia,
  DOWNLOAD_ARTWORK_KINDS,
  fillPath,
  type Guard,
  isAlbumDetails,
  isItemDetails,
  isLibrary,
  isMediaItem,
  isMusicGroup,
  isOpaqueId,
  ITEM_IMAGE_KINDS,
  type ItemImageKind,
  type Library,
  libraryOf,
  type MediaItem,
  PICTURE_PARAMS,
  PICTURE_PATHS,
  THUMBNAIL_STATES,
  thumbnailPath,
  titleItemIdOf,
  PICTURE_CONTENT_TYPES,
  pictureExtensionOf,
  decode,
} from '@raven/core'
import type { ServerInUse } from '@/main/servers/activeServer'
import {
  type DownloadEntry,
  type EntryPictures,
  FILING_KINDS,
  isPictureFolder,
  PICTURE_OWNERS,
  type PictureOwner,
  type SavedPicture,
  setArtwork,
  setFiling,
  isPicturesComplete,
  PICTURES_KINDS,
  savedPicturesOf,
  setPictures,
} from '@/main/downloads/downloadState'
import type { DownloadsStore } from '@/main/downloads/downloadStore'
import { DOWNLOAD_STALL_MS, type StreamFetch } from '@/main/downloads/fetchFile'
import {
  downloadsDirFor,
  pictureFolderFor,
  picturePathFor,
  picturesDirFor,
} from '@/main/downloads/space'
import { removeFolder } from '@/main/downloads/sweep'
import { errorText } from '@shared/desktop'
import { parseJson } from '@/main/parseJson'
import { type AllowedCall, CALL_NAMES } from '@/main/servers/allowlist'
import { loggable, type ServerCalls } from '@/main/servers/serverCalls'
import type { Timers } from '@shared/desktop'
import { HEADERS, HTTP_STATUSES, isSuccessStatus } from '@shared/http'

// The most of a picture kept; a larger one is skipped rather than read whole into memory.
export const PICTURE_MAX_BYTES = 16 * 1024 ** 2

type WriteBytesProps = { path: string; bytes: Uint8Array }

// The parts of `node:fs/promises` the pictures use; main passes a recursive `mkdir` and a forced, recursive `rm`.
export type PictureFs = {
  mkdir: (path: string) => Promise<void>
  writeBytes: (input: WriteBytesProps) => Promise<void>
  readdir: (path: string) => Promise<string[]>
  rm: (path: string) => Promise<void>
}

export type DownloadPicturesDeps = {
  // Its `update` is the service's `change`, so the page hears of each picture and library.
  store: DownloadsStore
  calls: Pick<ServerCalls, 'call' | 'credentials'>
  /**
   * A bare fetch with no cookie: a poster's or cover's address names its version, which is its
   * only key, and a thumbnail, which is no capability, carries the calls' `credentials`.
   */
  fetch: StreamFetch
  // The server in use: the downloads filed under its id are the ones it is asked about.
  server: ServerInUse
  // Whether the page is signed in, so main has an account to ask with.
  isSignedIn: () => boolean
  fs: PictureFs
  userData: string
  timers: Timers
  newId: () => string
  warn: (message: string) => void
  // Aborted as the service goes: the fetches stop, and a pass under way ends where it is.
  lifetime: AbortSignal
}

// A saved picture as the `raven-picture:` scheme serves it.
type PictureFile = { path: string; contentType: string }

export type DownloadPictures = {
  /**
   * Asks the server for what the downloads still lack: the library and title of an entry
   * confirmed before they were kept, then each title's poster and title art and each album's
   * cover, saved once however many downloads share them. What cannot be had now waits for the
   * next call. Never rejects.
   */
  fill: () => Promise<void>
  // Removes the picture folders no download names any more. Never rejects.
  sweep: () => Promise<void>
  fileOf: (pictureId: string) => PictureFile | null
}

// The item or album whose pictures an entry shows.
type PictureKey = { owner: PictureOwner; id: number }

const folderOf = ({ owner, id }: PictureKey): string => `${owner}-${id}`

// Whose pictures an entry shows: someone's, no one's, or not known while a video is unfiled.
const WHOSE_KINDS = { some: 'some', none: 'none', unknown: 'unknown' } as const

type Whose =
  | { kind: typeof WHOSE_KINDS.some; key: PictureKey }
  | { kind: typeof WHOSE_KINDS.none }
  | { kind: typeof WHOSE_KINDS.unknown }

const NO_ONES = { kind: WHOSE_KINDS.none } as const satisfies Whose

const someones = (key: PictureKey): Whose => ({ kind: WHOSE_KINDS.some, key })

// An unfiled video's title is not known yet; a filed one shows its title's item, if any.
const whoseTitle = ({ filing }: DownloadEntry): Whose => {
  if (filing.kind === FILING_KINDS.unfiled) return { kind: WHOSE_KINDS.unknown }
  if (filing.titleItemId === null) return NO_ONES
  return someones({ owner: PICTURE_OWNERS.item, id: filing.titleItemId })
}

/**
 * Whose pictures an entry shows: its album's for a track, its own file's frame thumbnail for a
 * video that wears one, else its title's.
 */
const whoseOf = (entry: DownloadEntry): Whose => {
  const { group, artwork, mediaId } = entry
  if (isMusicGroup(group)) {
    return group.cover === null
      ? NO_ONES
      : someones({ owner: PICTURE_OWNERS.album, id: group.cover.albumId })
  }
  if (artwork?.kind === DOWNLOAD_ARTWORK_KINDS.thumbnail) {
    return someones({ owner: PICTURE_OWNERS.media, id: mediaId })
  }
  return whoseTitle(entry)
}

const folderOfEntry = (entry: DownloadEntry): string | null => {
  const whose = whoseOf(entry)
  return whose.kind === WHOSE_KINDS.some ? folderOf(whose.key) : null
}

// One title's or album's pictures to fill, for every download of its server that shows them.
type Want = { serverId: string; key: PictureKey; folder: string }

const NO_PICTURES = {
  kind: PICTURES_KINDS.asked,
  art: null,
  logo: null,
  isComplete: true,
} as const satisfies EntryPictures

const ANSWER_KINDS = {
  value: 'value',
  // The server has no such title, album or file: nothing will ever come of asking again.
  gone: 'gone',
  // The server would not say now (a locked library, an account it refuses); the next pass asks again.
  refused: 'refused',
  // The server did not answer, so the pass ends rather than ask it for the rest.
  unreachable: 'unreachable',
} as const

type Answer<T> =
  | { kind: typeof ANSWER_KINDS.value; value: T }
  | { kind: Exclude<(typeof ANSWER_KINDS)[keyof typeof ANSWER_KINDS], typeof ANSWER_KINDS.value> }

// The addresses of a title's or album's pictures at their versions now; null for one it has none of.
type PicturePaths = { art: string | null; logo: string | null }

type ItemPicturePathProps = {
  id: number
  kind: ItemImageKind
  version: string | null
}

const itemPicturePath = ({ id, kind, version }: ItemPicturePathProps): string | null =>
  version === null
    ? null
    : fillPath({
        path: PICTURE_PATHS.item,
        params: {
          [PICTURE_PARAMS.id]: id,
          [PICTURE_PARAMS.kind]: kind,
          [PICTURE_PARAMS.version]: version,
        },
      })

type AlbumCoverPathProps = { albumId: number; coverVersion: string | null }

const albumCoverPath = ({ albumId, coverVersion }: AlbumCoverPathProps): string | null =>
  coverVersion === null
    ? null
    : fillPath({
        path: PICTURE_PATHS.album,
        params: { [PICTURE_PARAMS.id]: albumId, [PICTURE_PARAMS.version]: coverVersion },
      })

// The address of a video's frame thumbnail, null while the server has none ready.
const thumbnailPathOf = ({ id, thumbnail, thumbnailVersion }: MediaItem): string | null =>
  thumbnail === THUMBNAIL_STATES.ready ? thumbnailPath({ id, version: thumbnailVersion }) : null

/**
 * Whether an entry could wear a frame thumbnail it was not given, kept before thumbnails were: a
 * video that shows no picture, with no title or a title with no poster. The server is asked once
 * a launch whether its file has one.
 */
const mayGainThumbnail = ({ group, artwork, filing }: DownloadEntry): boolean =>
  !isMusicGroup(group) &&
  filing.kind === FILING_KINDS.filed &&
  artwork?.kind === DOWNLOAD_ARTWORK_KINDS.none

// What `thumbnailsAsked` holds a file by: the same media id on two servers is two files.
const thumbnailAskOf = ({
  serverId,
  mediaId,
}: Pick<DownloadEntry, 'serverId' | 'mediaId'>): string => `${serverId}/${mediaId}`

type BytesUpToProps = {
  body: ReadableStream<Uint8Array> | null
  max: number
  signal: AbortSignal
}

// A body's bytes, read only up to `max`; rejects past them, and null for an empty body.
const bytesUpTo = async ({ body, max, signal }: BytesUpToProps): Promise<Uint8Array | null> => {
  if (body === null) return null
  const read: { chunks: Uint8Array[]; bytes: number } = { chunks: [], bytes: 0 }
  const sink = new WritableStream<Uint8Array>({
    write: (chunk) => {
      read.bytes += chunk.length
      if (read.bytes > max) throw new RangeError('The picture is larger than Raven keeps')
      read.chunks.push(chunk)
    },
  })
  await body.pipeTo(sink, { signal })
  return read.bytes === 0 ? null : Buffer.concat(read.chunks)
}

type EachInTurnProps<T> = { items: readonly T[]; step: (item: T) => Promise<boolean> }

// Runs `step` over `items` one at a time; a step that answers false ends the run there.
const eachInTurn = <T>({ items, step }: EachInTurnProps<T>): Promise<boolean> =>
  items.reduce<Promise<boolean>>(
    async (previous, item) => (await previous) && step(item),
    Promise.resolve(true),
  )

// Each title and album whose pictures are not settled, once however many downloads share them.
const wantsOf = (entries: readonly DownloadEntry[]): Want[] =>
  entries
    .flatMap((entry): Want[] => {
      const whose = whoseOf(entry)
      if (whose.kind !== WHOSE_KINDS.some || isPicturesComplete(entry.pictures)) return []
      return [{ serverId: entry.serverId, key: whose.key, folder: folderOf(whose.key) }]
    })
    .filter(
      (want, index, wants) =>
        wants.findIndex(
          (first) => first.serverId === want.serverId && first.folder === want.folder,
        ) === index,
    )

// What saving one picture came to: the picture, and whether there is nothing left to ask for.
type Saved = { picture: SavedPicture | null; isSettled: boolean }

// A fill or a sweep, run in its turn.
type PictureTask = () => Promise<void>

const NOT_SAVED = { picture: null, isSettled: false } as const satisfies Saved

/**
 * The pictures the downloads keep on disk, beside them, so the Downloads page and the player's
 * header show them with no server: `pictures/<item-or-album>/<id>.<extension>` under each
 * server's downloads, one folder a title or an album, shared by all its downloads.
 */
export const createDownloadPictures = (deps: DownloadPicturesDeps): DownloadPictures => {
  const { store, fs, userData, warn } = deps
  const { lifetime } = deps
  // The files asked this launch whether they have a frame thumbnail, as `<serverId>/<mediaId>`.
  const thumbnailsAsked = new Set<string>()
  // Fills and sweeps run one at a time, so a sweep never meets a picture written but not yet named.
  const turns: { last: Promise<void>; waitingFill: Promise<void> | null } = {
    last: Promise.resolve(),
    waitingFill: null,
  }

  const inTurn = (task: PictureTask): Promise<void> => {
    turns.last = turns.last.then(task).catch((error: unknown) => {
      warn(`Raven could not keep its downloads' pictures: ${loggable(errorText(error))}`)
    })
    return turns.last
  }

  type AskProps<T> = { call: AllowedCall; guard: Guard<T> }

  const ask = async <T>({ call, guard }: AskProps<T>): Promise<Answer<T>> => {
    const result = await deps.calls.call({ call }).catch(() => null)
    if (result === null || !result.ok || lifetime.aborted) {
      return { kind: ANSWER_KINDS.unreachable }
    }
    if (result.status === HTTP_STATUSES.notFound) return { kind: ANSWER_KINDS.gone }
    if (result.status >= HTTP_STATUSES.badGateway) return { kind: ANSWER_KINDS.unreachable }
    if (!isSuccessStatus(result.status)) return { kind: ANSWER_KINDS.refused }
    const value = decode({ guard, value: parseJson(result.body) })
    return guard(value) ? { kind: ANSWER_KINDS.value, value } : { kind: ANSWER_KINDS.refused }
  }

  type FileLibraryProps = {
    entry: DownloadEntry
    // Each library asked for in this pass, so one is read once however many files it holds.
    libraries: Map<number, Promise<Answer<Library>>>
  }

  // Files an entry from before under its library and its title; false when the server is out of reach.
  const fileLibrary = async ({ entry, libraries }: FileLibraryProps): Promise<boolean> => {
    const { downloadId, mediaId } = entry
    const media = await ask({
      call: { name: CALL_NAMES.getMedia, mediaId },
      guard: isMediaItem,
    })
    if (media.kind !== ANSWER_KINDS.value) return media.kind !== ANSWER_KINDS.unreachable
    const { libraryId } = media.value
    const asked =
      libraries.get(libraryId) ??
      ask({ call: { name: CALL_NAMES.getLibrary, libraryId }, guard: isLibrary })
    libraries.set(libraryId, asked)
    const library = await asked
    if (library.kind !== ANSWER_KINDS.value) return library.kind !== ANSWER_KINDS.unreachable
    store.update((state) =>
      setFiling({
        state,
        downloadId,
        filing: {
          kind: FILING_KINDS.filed,
          library: libraryOf(library.value),
          titleItemId: titleItemIdOf(media.value),
        },
      }),
    )
    return true
  }

  // Gives a video with no picture its file's frame thumbnail; false when the server is out of reach.
  const gainThumbnail = async (entry: DownloadEntry): Promise<boolean> => {
    const { downloadId, mediaId } = entry
    const media = await ask({ call: { name: CALL_NAMES.getMedia, mediaId }, guard: isMediaItem })
    if (media.kind === ANSWER_KINDS.unreachable) return false
    if (media.kind === ANSWER_KINDS.refused) return true
    thumbnailsAsked.add(thumbnailAskOf(entry))
    // The server has no such file: nothing will come of asking again.
    if (media.kind !== ANSWER_KINDS.value) return true
    const artwork = artworkOfMedia(media.value)
    if (artwork.kind === DOWNLOAD_ARTWORK_KINDS.thumbnail) {
      store.update((state) => setArtwork({ state, downloadId, artwork }))
    }
    return true
  }

  const pathsOf = async ({ key }: Want): Promise<Answer<PicturePaths>> => {
    if (key.owner === PICTURE_OWNERS.media) {
      const media = await ask({
        call: { name: CALL_NAMES.getMedia, mediaId: key.id },
        guard: isMediaItem,
      })
      if (media.kind !== ANSWER_KINDS.value) return media
      // A thumbnail still being made is asked for again next pass, as a refusal is.
      if (media.value.thumbnail === THUMBNAIL_STATES.pending) return { kind: ANSWER_KINDS.refused }
      return { kind: ANSWER_KINDS.value, value: { art: thumbnailPathOf(media.value), logo: null } }
    }
    if (key.owner === PICTURE_OWNERS.album) {
      const details = await ask({
        call: { name: CALL_NAMES.getAlbum, albumId: key.id },
        guard: isAlbumDetails,
      })
      if (details.kind !== ANSWER_KINDS.value) return details
      const { id, coverVersion } = details.value.album
      return {
        kind: ANSWER_KINDS.value,
        value: { art: albumCoverPath({ albumId: id, coverVersion }), logo: null },
      }
    }
    const details = await ask({
      call: { name: CALL_NAMES.getItem, itemId: key.id },
      guard: isItemDetails,
    })
    if (details.kind !== ANSWER_KINDS.value) return details
    const { id, posterVersion, logoVersion } = details.value
    return {
      kind: ANSWER_KINDS.value,
      value: {
        art: itemPicturePath({ id, kind: ITEM_IMAGE_KINDS.poster, version: posterVersion }),
        logo: itemPicturePath({ id, kind: ITEM_IMAGE_KINDS.logo, version: logoVersion }),
      },
    }
  }

  type SaveProps = { want: Want; path: string | null }

  // Fetches one picture whole and writes it; a failure is logged and left for the next pass.
  const save = async ({ want, path }: SaveProps): Promise<Saved> => {
    if (path === null) return { picture: null, isSettled: true }
    if (!deps.server.isInUse(want.serverId)) return NOT_SAVED
    const server = deps.server.current()
    const late = new AbortController()
    const timer = deps.timers.set({ run: () => late.abort(), ms: DOWNLOAD_STALL_MS })
    const signal = AbortSignal.any([lifetime, late.signal])
    try {
      // A thumbnail is the account's to see, behind the PIN for a locked library, so it carries both.
      const headers = want.key.owner === PICTURE_OWNERS.media ? await deps.calls.credentials() : {}
      const response = await deps.fetch({ url: `${server.origin}${path}`, headers, signal })
      const extension = pictureExtensionOf(response.headers.get(HEADERS.contentType))
      if (response.status !== HTTP_STATUSES.ok || extension === null) {
        if (response.body !== null) await response.body.cancel().catch(() => undefined)
        warn(`Raven kept no picture for ${want.folder}: the server answered ${response.status}`)
        return NOT_SAVED
      }
      const bytes = await bytesUpTo({ body: response.body, max: PICTURE_MAX_BYTES, signal })
      if (bytes === null) return NOT_SAVED
      const picture = { id: deps.newId(), folder: want.folder, extension }
      const { serverId } = want
      await fs.mkdir(pictureFolderFor({ userData, serverId, folder: want.folder }))
      await fs.writeBytes({ path: picturePathFor({ userData, serverId, picture }), bytes })
      return { picture, isSettled: true }
    } catch (error) {
      if (!lifetime.aborted) {
        warn(`Raven kept no picture for ${want.folder}: ${loggable(errorText(error))}`)
      }
      return NOT_SAVED
    } finally {
      deps.timers.clear(timer)
    }
  }

  const membersOf = ({ serverId, folder }: Want): DownloadEntry[] =>
    store
      .read()
      .entries.filter((entry) => entry.serverId === serverId && folderOfEntry(entry) === folder)

  type ShareProps = { want: Want; pictures: EntryPictures }

  const share = ({ want, pictures }: ShareProps): void => {
    const downloadIds = membersOf(want).map(({ downloadId }) => downloadId)
    store.update((state) => setPictures({ state, downloadIds, pictures }))
  }

  // Saves what a title or album still lacks, for all its downloads; false when the server is out of reach.
  const fillWant = async (want: Want): Promise<boolean> => {
    const held = membersOf(want).map(({ pictures }) => pictures)
    const saved = held.map(savedPicturesOf)
    const kept = {
      art: saved.find(({ art }) => art !== null)?.art ?? null,
      logo: saved.find(({ logo }) => logo !== null)?.logo ?? null,
    }
    const settled = { kind: PICTURES_KINDS.asked, ...kept, isComplete: true } as const
    // A download that joins a title whose pictures are settled shows them, with nothing to ask.
    if (held.some(isPicturesComplete)) {
      share({ want, pictures: settled })
      return true
    }
    const paths = await pathsOf(want)
    if (paths.kind === ANSWER_KINDS.gone) share({ want, pictures: settled })
    if (paths.kind !== ANSWER_KINDS.value) return paths.kind !== ANSWER_KINDS.unreachable
    const art =
      kept.art === null
        ? await save({ want, path: paths.value.art })
        : { picture: kept.art, isSettled: true }
    const logo =
      kept.logo === null
        ? await save({ want, path: paths.value.logo })
        : { picture: kept.logo, isSettled: true }
    if (lifetime.aborted) return false
    share({
      want,
      pictures: {
        kind: PICTURES_KINDS.asked,
        art: art.picture,
        logo: logo.picture,
        isComplete: art.isSettled && logo.isSettled,
      },
    })
    return true
  }

  // The entries main can ask the server about now: its server is held and the page is signed in.
  const askable = (): DownloadEntry[] =>
    store
      .read()
      .entries.filter(({ serverId }) => deps.server.isInUse(serverId) && deps.isSignedIn())

  const fillAll = async (): Promise<void> => {
    if (lifetime.aborted) return
    const libraries = new Map<number, Promise<Answer<Library>>>()
    const isReached = await eachInTurn({
      items: askable().filter(({ filing }) => filing.kind === FILING_KINDS.unfiled),
      // A switch of server ends the pass: what is left is asked of its own server once it is in use.
      step: async (entry) =>
        deps.server.isInUse(entry.serverId) && fileLibrary({ entry, libraries }),
    })
    if (!isReached) return
    const isThumbnailReached = await eachInTurn({
      items: askable().filter(
        (entry) => mayGainThumbnail(entry) && !thumbnailsAsked.has(thumbnailAskOf(entry)),
      ),
      step: async (entry) => deps.server.isInUse(entry.serverId) && gainThumbnail(entry),
    })
    if (!isThumbnailReached) return
    // A title with no item, or a playlist with no cover, has no picture to wait for.
    const bare = store
      .read()
      .entries.filter(
        (entry) => !isPicturesComplete(entry.pictures) && whoseOf(entry).kind === WHOSE_KINDS.none,
      )
      .map(({ downloadId }) => downloadId)
    store.update((state) => setPictures({ state, downloadIds: bare, pictures: NO_PICTURES }))
    await eachInTurn({
      items: wantsOf(askable()),
      step: async (want) => deps.server.isInUse(want.serverId) && fillWant(want),
    })
  }

  // The names in a folder; none when it does not exist or cannot be read.
  const namesIn = (path: string): Promise<string[]> => fs.readdir(path).catch(() => [])

  const sweepServer = async (serverId: string): Promise<void> => {
    const names = (await namesIn(picturesDirFor({ userData, serverId }))).filter(isPictureFolder)
    // Read once the folder is listed, so a picture saved meanwhile keeps its folder.
    const named = new Set(
      store
        .read()
        .entries.filter((entry) => entry.serverId === serverId)
        .map(({ pictures }) => savedPicturesOf(pictures))
        .flatMap(({ art, logo }) => [art, logo])
        .flatMap((picture) => (picture === null ? [] : [picture.folder])),
    )
    await Promise.all(
      names
        .filter((name) => !named.has(name))
        .map((folder) =>
          removeFolder({
            fs,
            warn,
            path: pictureFolderFor({ userData, serverId, folder }),
            what: 'a picture folder no download names',
          }),
        ),
    )
  }

  const sweepAll = async (): Promise<void> => {
    const serverIds = (await namesIn(downloadsDirFor({ userData }))).filter(isOpaqueId)
    await Promise.all(serverIds.map(sweepServer))
  }

  const fill: DownloadPictures['fill'] = () => {
    // A fill asked for while one waits its turn is that one: it reads the entries when it starts.
    if (turns.waitingFill !== null) return turns.waitingFill
    const run = inTurn(() => {
      turns.waitingFill = null
      return fillAll()
    })
    turns.waitingFill = run
    return run
  }

  const fileOf: DownloadPictures['fileOf'] = (pictureId) => {
    const [found] = store.read().entries.flatMap(({ serverId, pictures }) => {
      const { art, logo } = savedPicturesOf(pictures)
      return [art, logo].flatMap((picture) =>
        picture !== null && picture.id === pictureId ? [{ serverId, picture }] : [],
      )
    })
    if (found === undefined) return null
    return {
      path: picturePathFor({ userData, ...found }),
      contentType: PICTURE_CONTENT_TYPES[found.picture.extension],
    }
  }

  return { fill, sweep: () => inTurn(sweepAll), fileOf }
}
