import {
  type AlbumSummary,
  type AudioBitrate,
  type AudioPlatform,
  type Infer,
  type PlaylistSummary,
  type Track,
  isAlbumSummary,
  isAudioBitrate,
  isNumber,
  isPlaylistSummary,
  isRecord,
  isString,
  isTrack,
  listOf,
  nullable,
  object,
  oneOf,
  savedOwnerOf,
} from '@raven/core'
import { DOWNLOAD_COPY } from '@raven/wren'
import {
  DOWNLOADS_FOLDER,
  downloadKbpsOf,
  downloadKeyOf,
  folderOf,
  folderOfPath,
  inFolder,
  keyOfEntry,
} from '@raven/native/headless'

// What a downloaded track's file is called, before its own extension: `media.flac`.
const MEDIA_NAME = 'media'

// An extension safe in a path; any other container saves as `media.bin`.
const SAFE_EXTENSION = /^[a-z0-9]{1,8}$/

const FALLBACK_EXTENSION = 'bin'

// The AAC a track's transcode is.
const TRANSCODE_EXTENSION = 'm4a'

/**
 * What a storage estimate takes a track whose bitrate the server has not read to run at: a CD's
 * PCM, so a lossless file is never undercounted.
 */
const FALLBACK_KBPS = 1411

const BITS_PER_KBPS = 1000

// A track as it downloads: `kbps` is null for its own file, else the transcode's bitrate.
type TrackDownload = { track: Track; kbps: AudioBitrate | null }

// The file's name: its own by its container (`media.flac`), or a transcode's `media.m4a`.
const mediaFileOf = ({ track, kbps }: TrackDownload): string => {
  const own = SAFE_EXTENSION.test(track.container) ? track.container : FALLBACK_EXTENSION
  return `${MEDIA_NAME}.${kbps === null ? own : TRANSCODE_EXTENSION}`
}

// Its album's cover, for the Downloads list, the lock screen and the car offline.
const COVER_FILE = 'cover.jpg'

// What an album's cover folder is called under its server's, before the album's id: one cover for all its tracks.
const COVER_FOLDER_PREFIX = 'cover-'

export const DOWNLOAD_STATUSES = {
  queued: 'queued',
  downloading: 'downloading',
  done: 'done',
  failed: 'failed',
} as const

// What a download was asked for from: an album's page, or a playlist's.
export const DOWNLOAD_SOURCES = { album: 'album', playlist: 'playlist' } as const

// How a press of Download ended: its tracks queued, or refused for passing the storage limit.
export const DOWNLOAD_OUTCOMES = { queued: 'queued', full: 'full' } as const

export type DownloadOutcome =
  | { kind: typeof DOWNLOAD_OUTCOMES.queued }
  | { kind: typeof DOWNLOAD_OUTCOMES.full; limitGb: number }

// The words a refused download is told in; null for one that was queued.
export const refusalOf = (outcome: DownloadOutcome): string | null => {
  switch (outcome.kind) {
    case DOWNLOAD_OUTCOMES.queued:
      return null
    case DOWNLOAD_OUTCOMES.full:
      return DOWNLOAD_COPY.full(outcome.limitGb)
    default: {
      const unknown: never = outcome
      return unknown
    }
  }
}

const BYTES_PER_KBPS_SECOND = 125

// A storage limit counts decimal gigabytes, as `formatBytes` does.
export const BYTES_PER_GB = 1_000_000_000

const isDownloadEntry = object({
  mediaId: isNumber,
  serverId: isString,
  /**
   * Null for the track's own file; the bitrate of a transcode, fetched only where this device's
   * player cannot decode the file (ALAC on Android), or by an earlier version.
   */
  kbps: nullable(isAudioBitrate),
  bytes: isNumber,
  // Under the app's documents, since the documents folder's own address moves on an update.
  path: isString,
  // The album cover's path beside it; null when the album has none or it could not be fetched.
  coverPath: nullable(isString),
  track: isTrack,
  // The album's summary when it was downloaded from its page; null for a playlist's track.
  album: nullable(isAlbumSummary),
  status: oneOf(Object.values(DOWNLOAD_STATUSES)),
  // Which time this track was queued: a fetch lands only on the entry it was started for.
  queueStamp: isNumber,
})

export type DownloadEntry = Infer<typeof isDownloadEntry>

const isDownloadedPlaylist = object({
  serverId: isString,
  playlist: isPlaylistSummary,
  mediaIds: listOf(isNumber),
})

// A downloaded playlist: its summary, and its tracks in order, each a download of its own.
type DownloadedPlaylist = Infer<typeof isDownloadedPlaylist>

export type DownloadCollection =
  | { kind: typeof DOWNLOAD_SOURCES.album; album: AlbumSummary }
  | { kind: typeof DOWNLOAD_SOURCES.playlist; playlist: PlaylistSummary }

export type DownloadsValues = {
  // The account this device's downloads belong to, claimed as it signs in; null until one has.
  ownerId: string | null
  // Each track by `downloadKeyOf`, so one server's media id never stands for another's.
  entries: Record<string, DownloadEntry>
  // Each playlist by `downloadKeyOf` of its server and its id.
  playlists: Record<string, DownloadedPlaylist>
}

// An album's cover folder, `downloads/<serverId>/cover-<albumId>`, which every track of it shares.
const coverFolderOf = (entry: DownloadEntry): string =>
  inFolder({
    folder: inFolder({ folder: DOWNLOADS_FOLDER, file: entry.serverId }),
    file: `${COVER_FOLDER_PREFIX}${entry.track.albumId}`,
  })

// Where a track's album cover is saved: in its album's cover folder, shared by all its tracks.
export const coverPathOf = (entry: DownloadEntry): string =>
  inFolder({ folder: coverFolderOf(entry), file: COVER_FILE })

/**
 * The folders a track's files are in: its own, and its cover's where that is its album's
 * (a download kept from before covers were shared has its cover in its own folder).
 */
export const foldersOfEntry = (entry: DownloadEntry): string[] => [
  ...new Set([
    folderOfPath(entry.path),
    ...(entry.coverPath === null ? [] : [folderOfPath(entry.coverPath)]),
  ]),
]

export const isDone = (entry: DownloadEntry): boolean => entry.status === DOWNLOAD_STATUSES.done

export const isUnderway = ({ status }: DownloadEntry): boolean =>
  status === DOWNLOAD_STATUSES.queued || status === DOWNLOAD_STATUSES.downloading

/**
 * The folders a kept track holds on to: its files', and its album's cover folder while it is
 * still on its way, since its cover is fetched there once its file is whole.
 */
export const heldFoldersOf = (entry: DownloadEntry): string[] =>
  isUnderway(entry) ? [...foldersOfEntry(entry), coverFolderOf(entry)] : foldersOfEntry(entry)

// Which of an entry's folders count as its own when it is let go of.
type FoldersOf = (entry: DownloadEntry) => string[]

type FoldersLeftOfProps = {
  released: readonly DownloadEntry[]
  remaining: readonly DownloadEntry[]
  foldersOf: FoldersOf
}

// The folders the `released` entries had, by `foldersOf`, that no `remaining` entry holds.
export const foldersLeftOf = ({ released, remaining, foldersOf }: FoldersLeftOfProps): string[] => {
  const held = new Set(remaining.flatMap(heldFoldersOf))
  return [...new Set(released.flatMap(foldersOf))].filter((folder) => !held.has(folder))
}

// The bytes the finished downloads take.
export const usedBytesOf = (entries: DownloadsValues['entries']): number =>
  Object.values(entries)
    .filter(isDone)
    .reduce((sum, entry) => sum + entry.bytes, 0)

// The kbps a track's own file runs at, or a CD's where the server has not read it.
const fileKbpsOf = (track: Track): number =>
  track.bitrate === null ? FALLBACK_KBPS : track.bitrate / BITS_PER_KBPS

// What the downloads will take, from each track's length and the bitrate it downloads at.
export const estimateOf = (downloads: readonly TrackDownload[]): number =>
  downloads.reduce(
    (sum, { track, kbps }) =>
      sum + (track.duration ?? 0) * (kbps ?? fileKbpsOf(track)) * BYTES_PER_KBPS_SECOND,
    0,
  )

type DownloadSizeOfProps = {
  album: AlbumSummary
  tracks: readonly Track[]
  audioPlatform: AudioPlatform
}

/**
 * What an album's download will take: its files' own size where the server says it, or an estimate
 * where it does not, or where some of them download as AAC on this device.
 */
export const downloadSizeOf = ({ album, tracks, audioPlatform }: DownloadSizeOfProps): number => {
  const downloads = tracks.map((track) => ({
    track,
    kbps: downloadKbpsOf({ track, platform: audioPlatform }),
  }))
  const isConverted = downloads.some(({ kbps }) => kbps !== null)
  return isConverted ? estimateOf(downloads) : (album.size ?? estimateOf(downloads))
}

// What the downloads take once those on their way are done: the finished bytes, and an estimate of the rest.
export const committedBytesOf = (entries: DownloadsValues['entries']): number =>
  usedBytesOf(entries) + estimateOf(Object.values(entries).filter(isUnderway))

type IsFetchWantedProps = {
  // The track's download so far, if it has one.
  kept: DownloadEntry | undefined
  // What the track downloads as on this device.
  kbps: AudioBitrate | null
}

/**
 * Whether a track asked for is fetched: it was never downloaded, its download failed, or it was
 * saved as something else, as an earlier version's transcode of a track this device plays whole.
 */
export const isFetchWanted = ({ kept, kbps }: IsFetchWantedProps): boolean =>
  kept === undefined || kept.status === DOWNLOAD_STATUSES.failed || kept.kbps !== kbps

type QueuedEntryOfProps = TrackDownload & {
  serverId: string
  // The track's download so far, if it has one.
  kept: DownloadEntry | undefined
  // The album it is asked for from; null from a playlist.
  album: AlbumSummary | null
  queueStamp: number
}

/**
 * A track's entry once asked for: one kept whole stays, held by the album too where it now is,
 * and one never downloaded or failed is queued afresh.
 */
export const queuedEntryOf = ({
  serverId,
  track,
  kbps,
  kept,
  album,
  queueStamp,
}: QueuedEntryOfProps): DownloadEntry => {
  if (kept !== undefined && !isFetchWanted({ kept, kbps }))
    return { ...kept, album: kept.album ?? album }
  return {
    mediaId: track.id,
    serverId,
    kbps,
    bytes: 0,
    path: inFolder({
      folder: folderOf({ serverId, mediaId: track.id }),
      file: mediaFileOf({ track, kbps }),
    }),
    coverPath: null,
    track,
    album: kept?.album ?? album,
    status: DOWNLOAD_STATUSES.queued,
    queueStamp,
  }
}

type UnheldOfProps = Pick<DownloadsValues, 'entries' | 'playlists'> & { keys: readonly string[] }

/**
 * The entries among `keys` no download holds any more: one is held by its album, once that was
 * downloaded, or by a downloaded playlist that lists it.
 */
export const unheldOf = ({ entries, playlists, keys }: UnheldOfProps): string[] =>
  keys.filter((key) => {
    const entry = entries[key]
    if (entry === undefined || entry.album !== null) return false
    return !Object.values(playlists).some(
      (each) => each.serverId === entry.serverId && each.mediaIds.includes(entry.mediaId),
    )
  })

type IsPlayableProps = { entry: DownloadEntry; audioPlatform: AudioPlatform }

// Whether this device's player decodes what was saved: a transcode always, a file by its codec.
const isPlayable = ({ entry, audioPlatform }: IsPlayableProps): boolean =>
  entry.kbps !== null || downloadKbpsOf({ track: entry.track, platform: audioPlatform }) === null

type DownloadsOfProps = { saved: unknown; audioPlatform: AudioPlatform }

/**
 * What was read back, each entry kept only where it is one. A download the app was stopped in
 * the middle of failed with it, so it reads back failed, to be tried again, and so does a file
 * this device's player cannot decode, which an earlier version saved and played silent.
 */
export const downloadsOf = ({ saved, audioPlatform }: DownloadsOfProps): DownloadsValues => {
  const kept = isRecord(saved) ? saved : {}
  const entries = isRecord(kept.entries) ? Object.values(kept.entries) : []
  const playlists = isRecord(kept.playlists) ? Object.values(kept.playlists) : []
  return {
    ownerId: savedOwnerOf(kept),
    entries: Object.fromEntries(
      entries.filter(isDownloadEntry).map((entry) => [
        keyOfEntry(entry),
        {
          ...entry,
          status:
            isDone(entry) && isPlayable({ entry, audioPlatform })
              ? entry.status
              : DOWNLOAD_STATUSES.failed,
        },
      ]),
    ),
    playlists: Object.fromEntries(
      playlists
        .filter(isDownloadedPlaylist)
        .map((each) => [downloadKeyOf({ serverId: each.serverId, id: each.playlist.id }), each]),
    ),
  }
}
