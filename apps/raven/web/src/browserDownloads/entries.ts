import {
  DOWNLOADING_STATUS,
  DOWNLOAD_STATUS_KINDS,
  type DownloadStatus,
  type DownloadView,
  FAILED_FIELDS,
  FAIL_REASONS,
  OTHER_FAILURE,
  PAUSED_STATUS,
  PAUSE_REASONS,
  type PauseReason,
  QUEUED_STATUS,
  READY_STATUS,
  settledFrom,
  union,
  type Infer,
  isBoolean,
  isContainerName,
  isDownloadArtwork,
  isDownloadFacts,
  isDownloadGroup,
  isDownloadLibrary,
  isDownloadStatus,
  isMediaId,
  isNumber,
  isOpaqueId,
  isRecord,
  isString,
  isSubtitleTrack,
  listOf,
  matching,
  nullable,
  object,
  oneOf,
  optional,
} from '@raven/core'
import { BROWSER_DOWNLOAD_COPY } from '@/browserDownloads/copy'
import type { DiskPath } from '@/browserDownloads/disk'
import { DOWNLOAD_WAYS } from '@/browserDownloads/ways'

// An account's id becomes a folder's name, so only what a Supabase id or `local` holds passes.
export const isAccountId = matching(/^[A-Za-z0-9_-]{1,64}$/u)

// The account every viewer shares on a server with accounts off, as the server names it.
export const LOCAL_ACCOUNT = 'local'

// A picture on disk: the opaque id the page shows it by, and its file's name in its title's folder.
const isSavedPicture = object({
  id: isOpaqueId,
  name: matching(/^[0-9a-f-]{36}\.(?:jpg|png|webp|avif)$/u),
})

export type SavedPicture = Infer<typeof isSavedPicture>

// A text subtitle saved as WebVTT beside its video, with the track it is as the server named it.
const isSavedSubtitle = object({ track: isSubtitleTrack, name: matching(/^\d{1,3}\.vtt$/u) })

export type SavedSubtitle = Infer<typeof isSavedSubtitle>

// Why a browser's download failed: the reasons Raven's main keeps, and those only a browser meets.
export const BROWSER_FAIL_REASONS = {
  gone: FAIL_REASONS.gone,
  account: FAIL_REASONS.account,
  other: FAIL_REASONS.other,
  locked: 'locked',
  answered: 'answered',
  noCopy: 'noCopy',
} as const

const PLAIN_FAILURE = object({
  reason: oneOf([
    BROWSER_FAIL_REASONS.gone,
    BROWSER_FAIL_REASONS.account,
    BROWSER_FAIL_REASONS.locked,
    BROWSER_FAIL_REASONS.noCopy,
  ]),
})

// The server answered with a status no reason names.
const ANSWERED_FAILURE = object({
  reason: oneOf([BROWSER_FAIL_REASONS.answered]),
  status: isNumber,
})

const isBrowserFailure = union(PLAIN_FAILURE, ANSWERED_FAILURE, OTHER_FAILURE)

export type BrowserFailure = Infer<typeof isBrowserFailure>

/**
 * A download's status as the index keeps it: why it stopped is a reason, and the Downloads page's
 * words are built from it as `viewOf` reads it.
 */
const isBrowserStatus = union(
  QUEUED_STATUS,
  DOWNLOADING_STATUS,
  PAUSED_STATUS,
  object({ ...FAILED_FIELDS, ...PLAIN_FAILURE.shape }),
  object({ ...FAILED_FIELDS, ...ANSWERED_FAILURE.shape }),
  object({ ...FAILED_FIELDS, ...OTHER_FAILURE.shape }),
  READY_STATUS,
)

export type BrowserStatus = Infer<typeof isBrowserStatus>

// Kept as the server sent it and checked again by whoever reads it, so a contract that grows drops no download.
const isKept = (value: unknown): value is unknown => value !== undefined

/**
 * One video the browser keeps, with all the Downloads page and the player show of it, so both
 * work with no server. `size` is the original's until a copy is ready, then the copy's.
 */
const ENTRY_FIELDS = {
  downloadId: isOpaqueId,
  accountId: isAccountId,
  mediaId: isMediaId,
  label: isString,
  group: isDownloadGroup,
  way: oneOf(Object.values(DOWNLOAD_WAYS)),
  extension: isContainerName,
  size: isNumber,
  createdAt: isNumber,
  artwork: isDownloadArtwork,
  library: nullable(isDownloadLibrary),
  // The server it came from, null for the home one; a page from before servers were kept left it out.
  fromServerId: optional(nullable(isOpaqueId)),
  // The item whose poster and title art the video wears: its show's for an episode.
  titleItemId: nullable(isNumber),
  pictures: object({
    art: nullable(isSavedPicture),
    logo: nullable(isSavedPicture),
    // Whether every picture the title has is saved; false asks again at the next fill.
    isComplete: isBoolean,
  }),
  subtitles: listOf(isSavedSubtitle),
  // Whether the subtitles were asked for and saved, so a finished download asks no more.
  hasSubtitles: isBoolean,
  facts: isDownloadFacts,
  // The `MediaItem` and its `MediaTracks`, as confirmed; null tracks until they are read.
  media: isKept,
  tracks: nullable(isKept),
  // Where the viewer left it, in seconds, and its length once the player learned it.
  position: isNumber,
  duration: nullable(isNumber),
}

const isBrowserEntry = object({ ...ENTRY_FIELDS, status: isBrowserStatus })

export type BrowserEntry = Infer<typeof isBrowserEntry>

// An entry as pages before reasons kept it: its status in the Downloads page's own words.
const isWordedEntry = object({ ...ENTRY_FIELDS, status: isDownloadStatus })

// The status of an HTTP answer in `BROWSER_DOWNLOAD_COPY.answered`'s words, which older pages kept.
const ANSWERED_WORDS = /^raven answered (\d{3})$/u

// Why an older page's paused download waits, read back from its words.
const pauseReasonOf = (message: string | null): PauseReason => {
  if (message === null) return PAUSE_REASONS.viewer
  return message === BROWSER_DOWNLOAD_COPY.full ? PAUSE_REASONS.noSpace : PAUSE_REASONS.unreachable
}

// The failures an older page kept in the words `failureWords` gives each, by those words.
const WORDED_FAILURES = new Map<string, BrowserFailure>([
  [BROWSER_DOWNLOAD_COPY.gone, { reason: BROWSER_FAIL_REASONS.gone }],
  [BROWSER_DOWNLOAD_COPY.account, { reason: BROWSER_FAIL_REASONS.account }],
  [BROWSER_DOWNLOAD_COPY.locked, { reason: BROWSER_FAIL_REASONS.locked }],
  [BROWSER_DOWNLOAD_COPY.noCopy, { reason: BROWSER_FAIL_REASONS.noCopy }],
])

// Why an older page's download failed, read back from its words; words no reason has are the server's own.
const failureOf = (message: string): BrowserFailure => {
  const answered = ANSWERED_WORDS.exec(message)?.[1] ?? null
  if (answered !== null) return { reason: BROWSER_FAIL_REASONS.answered, status: Number(answered) }
  return WORDED_FAILURES.get(message) ?? { reason: BROWSER_FAIL_REASONS.other, message }
}

// A status an older page kept in words, as a reason, so the page words it the same as before.
const keptOf = (status: DownloadStatus): BrowserStatus => {
  switch (status.kind) {
    case DOWNLOAD_STATUS_KINDS.paused:
      return { kind: status.kind, bytes: status.bytes, reason: pauseReasonOf(status.message) }
    case DOWNLOAD_STATUS_KINDS.failed:
      return { ...failureOf(status.message), kind: status.kind, bytes: status.bytes }
    case DOWNLOAD_STATUS_KINDS.queued:
    case DOWNLOAD_STATUS_KINDS.downloading:
    case DOWNLOAD_STATUS_KINDS.ready:
      return status
    default: {
      const unreachable: never = status
      return unreachable
    }
  }
}

// An entry as the index lists it now or as an older page did; none for anything else.
const entryOf = (value: unknown): BrowserEntry[] => {
  if (isBrowserEntry(value)) return [value]
  return isWordedEntry(value) ? [{ ...value, status: keptOf(value.status) }] : []
}

const INDEX_VERSION = 1

const DOWNLOADS_DIR = 'downloads'

const INDEX_FILE = 'index.json'

const SUBTITLES_DIR = 'subtitles'

const PICTURES_DIR = 'pictures'

// The one file that lists every download of every account on this browser.
export const INDEX_PATH = [DOWNLOADS_DIR, INDEX_FILE] as const satisfies DiskPath

type EntryPlace = Pick<BrowserEntry, 'accountId' | 'downloadId'>

export const folderOf = ({ accountId, downloadId }: EntryPlace): DiskPath => [
  DOWNLOADS_DIR,
  accountId,
  downloadId,
]

type MediaPlace = Pick<BrowserEntry, keyof EntryPlace | 'extension'>

export const mediaPathOf = (entry: MediaPlace): DiskPath => [
  ...folderOf(entry),
  `media.${entry.extension}`,
]

type SubtitlePathOfProps = { entry: EntryPlace; name: string }

export const subtitlePathOf = ({ entry, name }: SubtitlePathOfProps): DiskPath => [
  ...folderOf(entry),
  SUBTITLES_DIR,
  name,
]

type PictureFolderOfProps = { accountId: string; itemId: number }

// A title's pictures, kept once for every download of the account that shows them.
export const pictureFolderOf = ({ accountId, itemId }: PictureFolderOfProps): DiskPath => [
  DOWNLOADS_DIR,
  accountId,
  PICTURES_DIR,
  `item-${itemId}`,
]

type ThumbnailFolderOfProps = { accountId: string; mediaId: number }

// A video's frame thumbnail, kept for a download with no poster, such as a home video.
export const thumbnailFolderOf = ({ accountId, mediaId }: ThumbnailFolderOfProps): DiskPath => [
  DOWNLOADS_DIR,
  accountId,
  PICTURES_DIR,
  `media-${mediaId}`,
]

// A download cut off by a closed tab was on its way: it reads back as waiting its turn.
const settled = (entry: BrowserEntry): BrowserEntry => ({
  ...entry,
  status: settledFrom(entry.status),
})

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/**
 * The downloads an index file lists. A file that is not an index of this version lists none,
 * and an entry its guard does not pass is left out alone, so one bad entry hides no other. An
 * entry an older page kept in words reads back with its reason.
 */
export const readIndex = (text: string): BrowserEntry[] => {
  const index = parsed(text)
  if (!isRecord(index) || index.version !== INDEX_VERSION || !Array.isArray(index.entries)) {
    return []
  }
  return index.entries.flatMap(entryOf).map(settled)
}

export const writeIndex = (entries: readonly BrowserEntry[]): string =>
  JSON.stringify({ version: INDEX_VERSION, entries })

// The one server a browser downloads from, named as the protocol's views need: by an opaque id.
export const BROWSER_SERVER = {
  id: '00000000-0000-4000-8000-000000000000',
  name: 'raven',
} as const

type WatchedOfProps = Pick<BrowserEntry, 'position' | 'duration'>

const watchedOf = ({ position, duration }: WatchedOfProps): number | null =>
  duration === null || duration <= 0 ? null : Math.min(position / duration, 1)

// What the Downloads page says of why a download waits paused; none for the viewer's own pause.
const PAUSE_WORDS = {
  [PAUSE_REASONS.viewer]: null,
  [PAUSE_REASONS.noSpace]: BROWSER_DOWNLOAD_COPY.full,
  [PAUSE_REASONS.relocked]: BROWSER_DOWNLOAD_COPY.locked,
  [PAUSE_REASONS.unreachable]: BROWSER_DOWNLOAD_COPY.outage,
} as const satisfies Record<PauseReason, string | null>

// What the Downloads page says of why a download failed.
const failureWords = (failure: BrowserFailure): string => {
  switch (failure.reason) {
    case BROWSER_FAIL_REASONS.gone:
      return BROWSER_DOWNLOAD_COPY.gone
    case BROWSER_FAIL_REASONS.account:
      return BROWSER_DOWNLOAD_COPY.account
    case BROWSER_FAIL_REASONS.locked:
      return BROWSER_DOWNLOAD_COPY.locked
    case BROWSER_FAIL_REASONS.noCopy:
      return BROWSER_DOWNLOAD_COPY.noCopy
    case BROWSER_FAIL_REASONS.answered:
      return BROWSER_DOWNLOAD_COPY.answered(failure.status)
    case BROWSER_FAIL_REASONS.other:
      return failure.message
    default: {
      const unreachable: never = failure
      return unreachable
    }
  }
}

// A kept status in the Downloads page's words.
const viewStatusOf = (status: BrowserStatus): DownloadStatus => {
  switch (status.kind) {
    case DOWNLOAD_STATUS_KINDS.paused:
      return { kind: status.kind, bytes: status.bytes, message: PAUSE_WORDS[status.reason] }
    case DOWNLOAD_STATUS_KINDS.failed:
      return { kind: status.kind, bytes: status.bytes, message: failureWords(status) }
    case DOWNLOAD_STATUS_KINDS.queued:
    case DOWNLOAD_STATUS_KINDS.downloading:
    case DOWNLOAD_STATUS_KINDS.ready:
      return status
    default: {
      const unreachable: never = status
      return unreachable
    }
  }
}

// An entry as the Downloads page reads it: the protocol's view, which names no file or account.
export const viewOf = (entry: BrowserEntry): DownloadView => ({
  downloadId: entry.downloadId,
  serverId: BROWSER_SERVER.id,
  fromServerId: entry.fromServerId ?? null,
  label: entry.label,
  group: entry.group,
  serverName: BROWSER_SERVER.name,
  size: entry.size,
  status: viewStatusOf(entry.status),
  shouldAutoDelete: false,
  watched: watchedOf(entry),
  deletesAt: null,
  isLocked: false,
  artwork: entry.artwork,
  pictures: { art: entry.pictures.art?.id ?? null, logo: entry.pictures.logo?.id ?? null },
  library: entry.library,
  facts: entry.facts,
  createdAt: entry.createdAt,
  track: null,
})
