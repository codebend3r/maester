import {
  DOWNLOADING_STATUS,
  DOWNLOAD_STATUS_KINDS,
  FAILED_FIELDS,
  FAIL_REASONS,
  OTHER_FAILURE,
  PAUSED_STATUS,
  PAUSE_REASONS,
  type PauseReason,
  QUEUED_STATUS,
  READY_STATUS,
  advancedFrom,
  failedWith,
  isUnderWay,
  pausedFor,
  resumedFrom,
  startedFrom,
  type DownloadLibrary,
  type Infer,
  isBoolean,
  isContainerName,
  type DownloadArtwork,
  isDownloadArtwork,
  isDownloadFacts,
  isDownloadGroup,
  isDownloadLibrary,
  isMediaId,
  isNumber,
  isOpaqueId,
  isPictureExtension,
  isSidecarTrackId,
  isString,
  isTrack,
  isWatchedPercent,
  listOf,
  nullable,
  object,
  oneOf,
  optional,
  tagged,
  union,
} from '@raven/core'
import { isAccountRefusal } from '@/main/servers/authRefusals'

export const DOWNLOADS_FILE = 'downloads.json'

// The version `downloads.json` is written at.
export const DOWNLOADS_VERSION = 4

// A subtitle file kept beside the video: `trackId` is the server's `external-<n>`.
const isSidecar = object({ trackId: isSidecarTrackId, title: isString, language: isString })

// A file's size as the server gives it: a whole number of bytes above 0, or nothing to fetch.
export const isFileSize = (value: unknown): value is number =>
  isNumber(value) && Number.isSafeInteger(value) && value > 0

export const PENDING_FIELDS = {
  play: isBoolean,
  position: nullable(isNumber),
  furthest: nullable(isNumber),
  at: isNumber,
}

/**
 * What the server has not heard yet: a play to record, the last position to report, and the
 * furthest position since the last send. The server keeps how far a play got as the most it
 * hears, so a scrub back after the end must not be all it hears. `accountId` is the account
 * signed in to the server when it was noted, sent only under that account; null for what was
 * noted before plays belonged to an account, which goes to whoever is signed in.
 */
export const isPending = object({ ...PENDING_FIELDS, accountId: nullable(isString) })

// The failures that need nothing besides their reason.
const isPlainFailReason = oneOf([
  FAIL_REASONS.noSpace,
  FAIL_REASONS.changed,
  FAIL_REASONS.unreachable,
  FAIL_REASONS.gone,
])

const PLAIN_FAILURE = object({ reason: isPlainFailReason })
const ACCOUNT_FAILURE = object({
  reason: oneOf([FAIL_REASONS.account]),
  refusal: isAccountRefusal,
})

// Why a download failed, as an entry keeps it: the reason, and what that reason needs.
const isFailure = union(PLAIN_FAILURE, ACCOUNT_FAILURE, OTHER_FAILURE)

export type Failure = Infer<typeof isFailure>

/**
 * A file the outage retry requeued: failing again of the outage is no news, since the row has
 * said so since it began. The mark goes with the status, at its next change.
 */
const AFTER_OUTAGE_STATUS = object({
  ...QUEUED_STATUS.shape,
  isRetryAfterOutage: oneOf([true]),
})

/**
 * A download's status as `downloads.json` keeps it: why it stopped is a reason, and the page's
 * words are built from it when the page reads it.
 */
export const isEntryStatus = union(
  QUEUED_STATUS,
  AFTER_OUTAGE_STATUS,
  DOWNLOADING_STATUS,
  PAUSED_STATUS,
  object({ ...FAILED_FIELDS, ...PLAIN_FAILURE.shape }),
  object({ ...FAILED_FIELDS, ...ACCOUNT_FAILURE.shape }),
  object({ ...FAILED_FIELDS, ...OTHER_FAILURE.shape }),
  READY_STATUS,
)

/**
 * What a picture folder is named after: the item whose art it holds, the album whose cover, or
 * the file whose frame thumbnail, for a video with no poster.
 */
export const PICTURE_OWNERS = { item: 'item', album: 'album', media: 'media' } as const

export type PictureOwner = (typeof PICTURE_OWNERS)[keyof typeof PICTURE_OWNERS]

const PICTURE_FOLDER = new RegExp(
  `^(?:${Object.values(PICTURE_OWNERS).join('|')})-[1-9]\\d{0,15}$`,
  'u',
)

// A picture folder's name, `item-<id>`, `album-<id>` or `media-<id>`, which is all a path is ever built from.
export const isPictureFolder = (value: unknown): value is string =>
  isString(value) && PICTURE_FOLDER.test(value)

/**
 * A picture on disk: `pictures/<folder>/<id>.<extension>` under its server's downloads. The id is
 * all the page ever holds of it.
 */
export const isSavedPicture = object({
  id: isOpaqueId,
  folder: isPictureFolder,
  extension: isPictureExtension,
})

export type SavedPicture = Infer<typeof isSavedPicture>

// The field that tells an entry's pictures and its filing apart.
const ENTRY_TAG = { kind: 'kind' } as const

// Whether an entry's pictures were asked of its server yet.
export const PICTURES_KINDS = { unasked: 'unasked', asked: 'asked' } as const

/**
 * The pictures an entry shows from disk, shared by every entry of its title or album. Asked ones
 * are not `isComplete` while one could not be fetched, so the next pass asks again; complete with
 * a null means the server has none.
 */
const isEntryPictures = tagged({
  tag: ENTRY_TAG.kind,
  variants: {
    [PICTURES_KINDS.unasked]: {},
    [PICTURES_KINDS.asked]: {
      art: nullable(isSavedPicture),
      logo: nullable(isSavedPicture),
      isComplete: isBoolean,
    },
  },
})

export type EntryPictures = Infer<typeof isEntryPictures>

type AskedPictures = Extract<EntryPictures, { kind: typeof PICTURES_KINDS.asked }>

// The pictures an entry keeps on disk.
type SavedPictures = Pick<AskedPictures, 'art' | 'logo'>

const NONE_SAVED = { art: null, logo: null } as const satisfies SavedPictures

// What an entry's pictures saved to disk; nothing before they were asked for.
export const savedPicturesOf = (pictures: EntryPictures): SavedPictures =>
  pictures.kind === PICTURES_KINDS.asked ? pictures : NONE_SAVED

// Whether an entry's pictures are settled, so no pass asks for them again.
export const isPicturesComplete = (pictures: EntryPictures): boolean =>
  pictures.kind === PICTURES_KINDS.asked && pictures.isComplete

// Whether an entry is filed under its library and its title's item, which come together from the server.
export const FILING_KINDS = { unfiled: 'unfiled', filed: 'filed' } as const

/**
 * An entry confirmed before its library was kept is unfiled until the server says; a filed one
 * has its library and the item whose poster and title art it wears (its show's for an episode),
 * null for none.
 */
const isFiling = tagged({
  tag: ENTRY_TAG.kind,
  variants: {
    [FILING_KINDS.unfiled]: {},
    [FILING_KINDS.filed]: { library: isDownloadLibrary, titleItemId: nullable(isMediaId) },
  },
})

export type Filing = Infer<typeof isFiling>

export const UNFILED = { kind: FILING_KINDS.unfiled } as const satisfies Filing

// The pictures of an entry none was asked for yet.
export const UNASKED_PICTURES = { kind: PICTURES_KINDS.unasked } as const satisfies EntryPictures

/**
 * What every version of an entry keeps. What the Downloads page shows besides (its artwork and
 * the facts its grid sorts on) is optional, since a file written before they were kept has none.
 */
export const BASE_ENTRY_FIELDS = {
  downloadId: isOpaqueId,
  serverId: isOpaqueId,
  mediaId: isMediaId,
  label: isString,
  group: isDownloadGroup,
  container: isContainerName,
  size: isFileSize,
  duration: nullable(isNumber),
  watchedPercent: isWatchedPercent,
  sidecars: listOf(isSidecar),
  autoDelete: isBoolean,
  watchedAt: nullable(isNumber),
  /**
   * Where the server had playback when the download was confirmed, so a title streamed partway
   * opens there; 0 once a position is noted here, after which the local resume spot decides.
   */
  serverPosition: isNumber,
  createdAt: isNumber,
  // A track's `Track`, kept so Downloads queues it with no server; none for a video.
  track: optional(isTrack),
  artwork: optional(isDownloadArtwork),
  facts: optional(isDownloadFacts),
}

export const isDownloadEntry = object({
  ...BASE_ENTRY_FIELDS,
  filing: isFiling,
  pictures: isEntryPictures,
  status: isEntryStatus,
  pending: isPending,
})

export type DownloadEntry = Infer<typeof isDownloadEntry>

/**
 * What a removed download still owed its server, kept until the server hears it: removing a
 * download offline, as its auto-delete does, must not lose what was watched. What an account
 * watched waits here too once another signs in. One item per title and account.
 */
export const OWED_FIELDS = { serverId: isOpaqueId, mediaId: isMediaId }

export const isOwed = object({ ...OWED_FIELDS, pending: isPending })

export const isDownloadsState = object({
  version: oneOf([DOWNLOADS_VERSION]),
  entries: listOf(isDownloadEntry),
  autoDeleteDefault: isBoolean,
  owed: listOf(isOwed),
})

export type EntryStatus = Infer<typeof isEntryStatus>
export type Sidecar = Infer<typeof isSidecar>
export type Pending = Infer<typeof isPending>
export type Owed = Infer<typeof isOwed>
export type DownloadsState = Infer<typeof isDownloadsState>

export const EMPTY_DOWNLOADS: DownloadsState = {
  version: DOWNLOADS_VERSION,
  entries: [],
  autoDeleteDefault: false,
  owed: [],
}

export const NO_PENDING: Pending = {
  play: false,
  position: null,
  furthest: null,
  at: 0,
  accountId: null,
}

// A reducer's input: the state, and what it changes.
type WithState<P> = P & { state: DownloadsState }

type EntryByIdProps = WithState<{ downloadId: string }>

export const entryById = ({ state, downloadId }: EntryByIdProps): DownloadEntry | null =>
  state.entries.find((entry) => entry.downloadId === downloadId) ?? null

type EntryByMediaProps = WithState<{ serverId: string; mediaId: number }>

export const entryByMedia = ({
  state,
  serverId,
  mediaId,
}: EntryByMediaProps): DownloadEntry | null =>
  state.entries.find((entry) => entry.serverId === serverId && entry.mediaId === mediaId) ?? null

type WithStatusProps = { entry: DownloadEntry; status: DownloadEntry['status'] }

// `entry` with `status`, or the very entry when the status is the one it has.
const withStatus = ({ entry, status }: WithStatusProps): DownloadEntry =>
  status === entry.status ? entry : { ...entry, status }

type ChangeEntryProps = WithState<{
  downloadId: string
  change: (entry: DownloadEntry) => DownloadEntry
}>

/**
 * Applies `change` to one entry. An unknown id, or a `change` that hands the entry back,
 * returns `state` itself, so `JsonStore.update` sees no change and writes nothing.
 */
const changeEntry = ({ state, downloadId, change }: ChangeEntryProps): DownloadsState => {
  const current = entryById({ state, downloadId })
  if (current === null) return state
  const next = change(current)
  if (next === current) return state
  return {
    ...state,
    entries: state.entries.map((entry) => (entry === current ? next : entry)),
  }
}

type ChangeEachProps = WithState<{
  isTouched: (entry: DownloadEntry) => boolean
  change: (entry: DownloadEntry) => DownloadEntry
}>

// Applies `change` to every entry `isTouched` picks; the same state when it picks none.
const changeEach = ({ state, isTouched, change }: ChangeEachProps): DownloadsState => {
  if (!state.entries.some(isTouched)) return state
  return {
    ...state,
    entries: state.entries.map((entry) => (isTouched(entry) ? change(entry) : entry)),
  }
}

type SameMediaProps = { left: DownloadEntry; right: DownloadEntry }

const isSameMedia = ({ left, right }: SameMediaProps): boolean =>
  left.serverId === right.serverId && left.mediaId === right.mediaId

type QueueProps = WithState<{ entries: readonly DownloadEntry[] }>

// Each entry not yet known, the first of any the list repeats.
export const queue = ({ state, entries }: QueueProps): DownloadsState => {
  const added = entries.filter(
    (entry, index) =>
      !state.entries.some((known) => isSameMedia({ left: known, right: entry })) &&
      entries.findIndex((first) => isSameMedia({ left: first, right: entry })) === index,
  )
  if (added.length === 0) return state
  return { ...state, entries: [...state.entries, ...added] }
}

type StartProps = WithState<{ downloadId: string }>

/**
 * Only a queued file starts: a run begins for one, and a pause or a failure that came while it
 * read its ticket must stand.
 */
export const start = ({ state, downloadId }: StartProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) => withStatus({ entry, status: startedFrom(entry.status) }),
  })

type AdvanceProps = WithState<{ downloadId: string; bytes: number }>

export const advance = ({ state, downloadId, bytes }: AdvanceProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) => withStatus({ entry, status: advancedFrom({ status: entry.status, bytes }) }),
  })

type PausedProps = { entry: DownloadEntry; reason: PauseReason }

const paused = ({ entry, reason }: PausedProps): DownloadEntry => ({
  ...entry,
  status: pausedFor({ status: entry.status, size: entry.size, reason }),
})

type PauseProps = WithState<{ downloadId: string; reason: PauseReason }>

export const pause = ({ state, downloadId, reason }: PauseProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) => (isUnderWay(entry) ? paused({ entry, reason }) : entry),
  })

type PauseUnderWayProps = WithState<{ reason: PauseReason }>

// Every file still under way waits paused for `reason`.
export const pauseUnderWay = ({ state, reason }: PauseUnderWayProps): DownloadsState =>
  changeEach({ state, isTouched: isUnderWay, change: (entry) => paused({ entry, reason }) })

// Whether a file waits on an outage, which the queue tries again on its own.
export const isWaitingOnOutage = ({ status }: DownloadEntry): boolean =>
  (status.kind === DOWNLOAD_STATUS_KINDS.paused && status.reason === PAUSE_REASONS.unreachable) ||
  (status.kind === DOWNLOAD_STATUS_KINDS.failed && status.reason === FAIL_REASONS.unreachable)

// Whether a file waits paused because its server locked its library again.
export const isRelocked = ({ status }: DownloadEntry): boolean =>
  status.kind === DOWNLOAD_STATUS_KINDS.paused && status.reason === PAUSE_REASONS.relocked

/**
 * The viewer's Pause all: what runs or waits pauses, and so does what waits on an outage, or
 * the outage retry would start it again. A relocked file keeps its reason, so it still unlocks.
 */
export const pauseEverything = (state: DownloadsState): DownloadsState =>
  changeEach({
    state,
    isTouched: (entry) => isUnderWay(entry) || isWaitingOnOutage(entry),
    change: (entry) => paused({ entry, reason: PAUSE_REASONS.viewer }),
  })

// Whether the outage retry requeued this file, which has not started since.
type WithStatusOnly = Pick<DownloadEntry, 'status'>

export const isAfterOutage = ({ status }: WithStatusOnly): boolean =>
  status.kind === DOWNLOAD_STATUS_KINDS.queued && 'isRetryAfterOutage' in status

type QueuedAsProps = { status: EntryStatus; isRetryAfterOutage: boolean }

// A queued status marked, or not, as the outage retry's; any other status stands.
const queuedAs = ({ status, isRetryAfterOutage }: QueuedAsProps): EntryStatus => {
  if (status.kind !== DOWNLOAD_STATUS_KINDS.queued) return status
  if (isAfterOutage({ status }) === isRetryAfterOutage) return status
  if (isRetryAfterOutage) return { kind: DOWNLOAD_STATUS_KINDS.queued, isRetryAfterOutage }
  return { kind: DOWNLOAD_STATUS_KINDS.queued }
}

type ResumeProps = WithState<{ downloadId: string; isRetryAfterOutage: boolean }>

// A paused or failed file goes back in the queue, marked when the outage retry is what requeued it.
export const resume = ({ state, downloadId, isRetryAfterOutage }: ResumeProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) =>
      withStatus({
        entry,
        status: queuedAs({ status: resumedFrom(entry.status), isRetryAfterOutage }),
      }),
  })

type FailProps = WithState<{ downloadId: string; failure: Failure }>

// A ready file stays ready: its video is in place whatever came after.
export const fail = ({ state, downloadId, failure }: FailProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) =>
      entry.status.kind === DOWNLOAD_STATUS_KINDS.ready
        ? entry
        : { ...entry, status: failedWith({ status: entry.status, size: entry.size, failure }) },
  })

type FinishProps = WithState<{ downloadId: string }>

export const finish = ({ state, downloadId }: FinishProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) =>
      entry.status.kind === DOWNLOAD_STATUS_KINDS.ready
        ? entry
        : { ...entry, status: { kind: DOWNLOAD_STATUS_KINDS.ready } },
  })

type HasPendingProps = { pending: Pending }

// Whether the server has yet to hear something of this download or owed item.
export const hasPending = ({ pending }: HasPendingProps): boolean =>
  pending.play || pending.position !== null || pending.furthest !== null

// What one round of a sync sent: the play, if it went, and the positions it carried.
type Sent = { sentPlay: boolean; sentPosition: number | null; sentFurthest: number | null }

type ClearedOfProps = Sent & { pending: Pending }

// `pending` less what a sync sent; the same object when the send cleared nothing.
const clearedOf = ({ pending, sentPlay, sentPosition, sentFurthest }: ClearedOfProps): Pending => {
  const position = pending.position === sentPosition ? null : pending.position
  const furthest = pending.furthest === sentFurthest ? null : pending.furthest
  const play = sentPlay ? false : pending.play
  if (play === pending.play && position === pending.position && furthest === pending.furthest) {
    return pending
  }
  return { ...pending, play, position, furthest }
}

// One owed item: a title of a server, under the account its play and positions belong to.
type OwedKey = { serverId: string; mediaId: number; accountId: string | null }

const isOwedAs =
  ({ serverId, mediaId, accountId }: OwedKey) =>
  (item: Owed): boolean =>
    item.serverId === serverId && item.mediaId === mediaId && item.pending.accountId === accountId

type OwedOfProps = WithState<OwedKey>

export const owedOf = ({ state, ...key }: OwedOfProps): Owed | null =>
  state.owed.find(isOwedAs(key)) ?? null

type FurthestOfProps = { a: number | null; b: number | null }

// The higher of two positions, either of which may be none.
const furthestOf = ({ a, b }: FurthestOfProps): number | null =>
  a === null ? b : Math.max(a, b ?? a)

type MergePendingProps = { a: Pending; b: Pending }

/**
 * Two pending records of one title as one: a play either owes, the newer last position, and the
 * furthest of both (never below that position), as `notePending` folds a report into what is
 * pending.
 */
const mergePending = ({ a, b }: MergePendingProps): Pending => {
  const [older, newer] = a.at <= b.at ? [a, b] : [b, a]
  const position = newer.position ?? older.position
  const furthest = furthestOf({ a: a.furthest, b: b.furthest })
  return {
    play: a.play || b.play,
    position,
    furthest: position === null || furthest === null ? furthest : Math.max(furthest, position),
    at: newer.at,
    accountId: newer.accountId,
  }
}

type OweInProps = { owed: readonly Owed[]; item: Owed }

// `owed` with `item` folded in: merged into the item of its title and account, else added.
export const oweIn = ({ owed, item }: OweInProps): Owed[] => {
  const { serverId, mediaId, pending } = item
  const known = owed.find(isOwedAs({ serverId, mediaId, accountId: pending.accountId }))
  if (known === undefined) return [...owed, item]
  const merged = { ...known, pending: mergePending({ a: known.pending, b: pending }) }
  return owed.map((each) => (each === known ? merged : each))
}

type OweProps = WithState<{ entries: readonly DownloadEntry[] }>

/**
 * `owed` with what these entries still owe their servers folded in, one item per title and
 * account: what one account watched never folds into another's.
 */
export const owe = ({ state, entries }: OweProps): Owed[] =>
  entries
    .filter(hasPending)
    .reduce<Owed[]>(
      (owed, { serverId, mediaId, pending }) =>
        oweIn({ owed, item: { serverId, mediaId, pending } }),
      state.owed,
    )

type OweOtherAccountsProps = WithState<{ serverId: string; accountId: string | null }>

/**
 * The account signed in to a server changed: what its downloads hold pending for any other
 * account moves to `owed` under that account, where it waits until that account signs in to the
 * server again. What was noted for no account stays, for whoever is signed in.
 */
export const oweOtherAccounts = ({
  state,
  serverId,
  accountId,
}: OweOtherAccountsProps): DownloadsState => {
  const isOwing = (entry: DownloadEntry): boolean =>
    entry.serverId === serverId &&
    hasPending(entry) &&
    entry.pending.accountId !== null &&
    entry.pending.accountId !== accountId
  const owing = state.entries.filter(isOwing)
  if (owing.length === 0) return state
  return {
    ...state,
    entries: state.entries.map((entry) =>
      isOwing(entry) ? { ...entry, pending: NO_PENDING } : entry,
    ),
    owed: owe({ state, entries: owing }),
  }
}

type RemoveProps = WithState<{ downloadId: string }>

// Drops one entry; what the server has not heard of it moves to `owed` in the same change.
export const remove = ({ state, downloadId }: RemoveProps): DownloadsState => {
  const removed = entryById({ state, downloadId })
  if (removed === null) return state
  return {
    ...state,
    entries: state.entries.filter((entry) => entry !== removed),
    owed: owe({ state, entries: [removed] }),
  }
}

// Drops every entry; what the servers have not heard of them moves to `owed`.
export const removeAll = (state: DownloadsState): DownloadsState =>
  state.entries.length === 0
    ? state
    : { ...state, entries: [], owed: owe({ state, entries: state.entries }) }

type ClearOwedProps = WithState<OwedKey & Sent>

// What the server took is no longer owed; an item it took all of goes.
export const clearOwed = ({
  state,
  serverId,
  mediaId,
  accountId,
  sentPlay,
  sentPosition,
  sentFurthest,
}: ClearOwedProps): DownloadsState => {
  const current = owedOf({ state, serverId, mediaId, accountId })
  if (current === null) return state
  const pending = clearedOf({ pending: current.pending, sentPlay, sentPosition, sentFurthest })
  if (pending === current.pending) return state
  const owed = hasPending({ pending })
    ? state.owed.map((item) => (item === current ? { ...item, pending } : item))
    : state.owed.filter((item) => item !== current)
  return { ...state, owed }
}

type DropOwedProps = WithState<OwedKey>

// The server will never take this owed item (a 403 or a 404), so it goes.
export const dropOwed = ({ state, ...key }: DropOwedProps): DownloadsState => {
  const current = owedOf({ state, ...key })
  return current === null
    ? state
    : { ...state, owed: state.owed.filter((item) => item !== current) }
}

type SetSidecarsProps = WithState<{ downloadId: string; sidecars: readonly Sidecar[] }>

// The subtitles a finished download keeps beside its video.
export const setSidecars = ({ state, downloadId, sidecars }: SetSidecarsProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) =>
      entry.sidecars.length === 0 && sidecars.length === 0
        ? entry
        : { ...entry, sidecars: [...sidecars] },
  })

type SetFilingProps = WithState<{ downloadId: string; filing: Filing }>

// What the server said of an entry confirmed before its library and its title's item were kept.
export const setFiling = ({ state, downloadId, filing }: SetFilingProps): DownloadsState =>
  changeEntry({ state, downloadId, change: (entry) => ({ ...entry, filing }) })

// The library an entry is filed under, null while it is unfiled.
type WithFiling = Pick<DownloadEntry, 'filing'>

export const libraryOfEntry = ({ filing }: WithFiling): DownloadLibrary | null =>
  filing.kind === FILING_KINDS.filed ? filing.library : null

type SetArtworkProps = WithState<{ downloadId: string; artwork: DownloadArtwork }>

/**
 * A new picture for an entry that had none, such as a home video's frame thumbnail: its pictures
 * are asked for again under it.
 */
export const setArtwork = ({ state, downloadId, artwork }: SetArtworkProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) => ({
      ...entry,
      artwork,
      pictures: UNASKED_PICTURES,
    }),
  })

type SetPicturesProps = WithState<{
  downloadIds: readonly string[]
  pictures: EntryPictures
}>

// The pictures saved for a title or an album, on each of its entries.
export const setPictures = ({ state, downloadIds, pictures }: SetPicturesProps): DownloadsState =>
  downloadIds.reduce(
    (changed, downloadId) =>
      changeEntry({ state: changed, downloadId, change: (entry) => ({ ...entry, pictures }) }),
    state,
  )

type SetAutoDeleteProps = WithState<{ downloadId: string; autoDelete: boolean; at: number }>

/**
 * Switching the option on for a title already watched moves an older `watchedAt` up to `at`:
 * from then on it says when the ten-minute clock counts from, so the switch never deletes at
 * once, not even at the next launch. Nothing else reads it as a time, only against null.
 */
export const setAutoDelete = ({
  state,
  downloadId,
  autoDelete,
  at,
}: SetAutoDeleteProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) => {
      if (entry.autoDelete === autoDelete) return entry
      const { watchedAt } = entry
      const isRestarted = autoDelete && watchedAt !== null && watchedAt < at
      return { ...entry, autoDelete, watchedAt: isRestarted ? at : watchedAt }
    },
  })

type SetAutoDeleteDefaultProps = WithState<{ autoDelete: boolean }>

export const setAutoDeleteDefault = ({
  state,
  autoDelete,
}: SetAutoDeleteDefaultProps): DownloadsState =>
  state.autoDeleteDefault === autoDelete ? state : { ...state, autoDeleteDefault: autoDelete }

type NoteWatchedProps = WithState<{
  downloadId: string
  position: number
  duration: number | null
  at: number
}>

// Marks the first time playback reaches the library's Watched at; a later report never moves it.
export const noteWatched = ({
  state,
  downloadId,
  position,
  duration,
  at,
}: NoteWatchedProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) => {
      const total = duration ?? entry.duration
      if (entry.watchedAt !== null || total === null || total <= 0) return entry
      return position / total >= entry.watchedPercent / 100 ? { ...entry, watchedAt: at } : entry
    },
  })

type ForgetServerPositionProps = WithState<{ downloadId: string }>

// A position was noted here, so the server's resume spot no longer says where the file starts.
export const forgetServerPosition = ({
  state,
  downloadId,
}: ForgetServerPositionProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) => (entry.serverPosition === 0 ? entry : { ...entry, serverPosition: 0 }),
  })

type NotePendingProps = WithState<{
  downloadId: string
  play: boolean
  position: number
  at: number
  accountId: string | null
}>

/**
 * `play` is sticky: a position report must not erase a play the server has not heard. `furthest`
 * only rises until a send clears it. What the entry held for another account moves to `owed`
 * first, so one account's report never folds into another's.
 */
export const notePending = ({
  state,
  downloadId,
  play,
  position,
  at,
  accountId,
}: NotePendingProps): DownloadsState => {
  const current = entryById({ state, downloadId })
  if (current === null) return state
  const isOtherAccount = hasPending(current) && current.pending.accountId !== accountId
  const owed = isOtherAccount ? owe({ state, entries: [current] }) : state.owed
  const before = isOtherAccount ? NO_PENDING : current.pending
  return changeEntry({
    state: { ...state, owed },
    downloadId,
    change: (entry) => ({
      ...entry,
      pending: {
        play: before.play || play,
        position,
        furthest: Math.max(before.furthest ?? position, position),
        at,
        accountId,
      },
    }),
  })
}

type ClearPendingProps = WithState<Sent & { downloadId: string }>

/**
 * Clears what a sync sent. A position saved during the call differs from `sentPosition` and
 * stays, as a furthest raised during it differs from `sentFurthest`; a play is cleared only when
 * `sentPlay`, so one flagged by an open during a call that did not carry it stays too.
 */
export const clearPending = ({
  state,
  downloadId,
  sentPlay,
  sentPosition,
  sentFurthest,
}: ClearPendingProps): DownloadsState =>
  changeEntry({
    state,
    downloadId,
    change: (entry) => {
      const pending = clearedOf({ pending: entry.pending, sentPlay, sentPosition, sentFurthest })
      return pending === entry.pending ? entry : { ...entry, pending }
    },
  })

// The group a row is in, as one string a `Map` can key by: its server and its `group.key`.
const groupIdOf = ({ serverId, group }: DownloadEntry): string =>
  JSON.stringify([serverId, group.key])

type SameGroupProps = { a: DownloadEntry; b: DownloadEntry }

// Whether two rows are one group: the same server and the same `group.key`, whatever their kind or title.
export const sameGroup = ({ a, b }: SameGroupProps): boolean => groupIdOf(a) === groupIdOf(b)

/**
 * Newest group first, by the newest `createdAt` among its rows, with a group's rows together
 * in `group.order`. A lone row is a group of one, so it sorts by its own `createdAt`.
 */
export const sortDownloads = (entries: readonly DownloadEntry[]): DownloadEntry[] => {
  const keyed = entries.map((entry) => ({ entry, groupId: groupIdOf(entry) }))
  const newest = keyed.reduce(
    (latest, { entry, groupId }) =>
      latest.set(groupId, Math.max(latest.get(groupId) ?? entry.createdAt, entry.createdAt)),
    new Map<string, number>(),
  )
  return keyed
    .map((row) => ({ ...row, newest: newest.get(row.groupId) ?? row.entry.createdAt }))
    .toSorted(
      (a, b) =>
        b.newest - a.newest ||
        a.groupId.localeCompare(b.groupId) ||
        a.entry.group.order - b.entry.group.order ||
        b.entry.createdAt - a.entry.createdAt,
    )
    .map(({ entry }) => entry)
}
