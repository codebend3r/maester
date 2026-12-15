import {
  AUTH_REFUSALS,
  DOWNLOAD_STATUS_KINDS,
  type Infer,
  isBoolean,
  isDownloadLibrary,
  isMediaId,
  isNumber,
  isString,
  listOf,
  object,
  nullable,
  oneOf,
  optional,
  union,
  DOWNLOADING_STATUS,
  FAIL_REASONS,
  PAUSED_STATUS,
  QUEUED_STATUS,
  READY_STATUS,
} from '@raven/core'
import {
  BASE_ENTRY_FIELDS,
  type DownloadEntry,
  DOWNLOADS_VERSION,
  EMPTY_DOWNLOADS,
  type EntryStatus,
  type Filing,
  FILING_KINDS,
  isAfterOutage,
  isDownloadsState,
  isSavedPicture,
  isEntryStatus,
  isOwed,
  isPending,
  UNASKED_PICTURES,
  OWED_FIELDS,
  type Pending,
  PENDING_FIELDS,
  PICTURES_KINDS,
  type DownloadsState,
  UNFILED,
} from '@/main/downloads/downloadState'
import { JSON_READ_KINDS, readJsonFile, type JsonStore, type StateFs } from '@/main/stateStore'

// The pictures versions 1 to 3 kept of an entry once they were asked for.
const isPicturesV3 = object({
  art: nullable(isSavedPicture),
  logo: nullable(isSavedPicture),
  isComplete: isBoolean,
})

/**
 * What versions 1 to 3 kept of an entry besides: its library and its title's item, filled in
 * together from the server, and its pictures, each left out until known.
 */
const ENTRY_FIELDS_V3 = {
  ...BASE_ENTRY_FIELDS,
  library: optional(isDownloadLibrary),
  titleItemId: optional(nullable(isMediaId)),
  pictures: optional(isPicturesV3),
}

// What version 1 kept pending, before a play belonged to an account.
const isPendingV1 = object(PENDING_FIELDS)

// The reasons versions 1 and 2 failed a download for: `unauthorized` was read but never written.
const V2_FAIL_REASONS = {
  noSpace: 'noSpace',
  changed: 'changed',
  unauthorized: 'unauthorized',
  unreachable: 'unreachable',
  gone: 'gone',
  other: 'other',
} as const

// A status as versions 1 and 2 kept it: every failure carried a message, empty but for `other`.
const isEntryStatusV2 = union(
  QUEUED_STATUS,
  DOWNLOADING_STATUS,
  PAUSED_STATUS,
  object({
    kind: oneOf([DOWNLOAD_STATUS_KINDS.failed]),
    bytes: isNumber,
    reason: oneOf(Object.values(V2_FAIL_REASONS)),
    message: isString,
  }),
  READY_STATUS,
)

const isDownloadsV2 = object({
  version: oneOf([2]),
  entries: listOf(object({ ...ENTRY_FIELDS_V3, status: isEntryStatusV2, pending: isPending })),
  autoDeleteDefault: isBoolean,
  owed: listOf(isOwed),
})

const isDownloadsV1 = object({
  version: oneOf([1]),
  entries: listOf(object({ ...ENTRY_FIELDS_V3, status: isEntryStatusV2, pending: isPendingV1 })),
  autoDeleteDefault: isBoolean,
  owed: listOf(object({ ...OWED_FIELDS, pending: isPendingV1 })),
})

const isDownloadsV3 = object({
  version: oneOf([3]),
  entries: listOf(object({ ...ENTRY_FIELDS_V3, status: isEntryStatus, pending: isPending })),
  autoDeleteDefault: isBoolean,
  owed: listOf(isOwed),
})

/**
 * What `downloads.json` may hold: this version, the one before an entry's filing and pictures
 * were always there, the one before a failure kept only what its reason needs, or the one
 * before plays belonged to an account.
 */
const isStoredDownloads = union(isDownloadsV1, isDownloadsV2, isDownloadsV3, isDownloadsState)

// Version 1 noted no account, so what it kept pending goes to whoever is signed in, as it did.
const sharedPending = ({ play, position, furthest, at }: Infer<typeof isPendingV1>): Pending => ({
  play,
  position,
  furthest,
  at,
  accountId: null,
})

type StatusV2 = Infer<typeof isEntryStatusV2>

/**
 * A version 2 status as this version keeps it: a failure keeps only what its reason needs. The
 * `unauthorized` no version wrote is the account signed out; an `other` keeps its words.
 */
const statusFromV2 = (status: StatusV2): EntryStatus => {
  if (status.kind !== DOWNLOAD_STATUS_KINDS.failed) return status
  const { bytes, reason, message } = status
  const failed = DOWNLOAD_STATUS_KINDS.failed
  switch (reason) {
    case V2_FAIL_REASONS.unauthorized:
      return { kind: failed, bytes, reason: FAIL_REASONS.account, refusal: AUTH_REFUSALS.signedOut }
    case V2_FAIL_REASONS.other:
      return { kind: failed, bytes, reason: FAIL_REASONS.other, message }
    case V2_FAIL_REASONS.noSpace:
    case V2_FAIL_REASONS.changed:
    case V2_FAIL_REASONS.unreachable:
    case V2_FAIL_REASONS.gone:
      return { kind: failed, bytes, reason }
    default: {
      const unreachable: never = reason
      return unreachable
    }
  }
}

type V2Downloads = Infer<typeof isDownloadsV2>

const fromV2 = (stored: V2Downloads): V3Downloads => ({
  ...stored,
  version: 3,
  entries: stored.entries.map((entry) => ({ ...entry, status: statusFromV2(entry.status) })),
})

type V3Downloads = Infer<typeof isDownloadsV3>

type EntryV3 = V3Downloads['entries'][number]

type FilingV3 = Pick<EntryV3, 'library' | 'titleItemId'>

// An entry with a library was filed with its title's item; one without has not been yet.
const filingOf = ({ library, titleItemId }: FilingV3): Filing =>
  library === undefined
    ? UNFILED
    : { kind: FILING_KINDS.filed, library, titleItemId: titleItemId ?? null }

const entryFromV3 = ({ library, titleItemId, pictures, ...entry }: EntryV3): DownloadEntry => ({
  ...entry,
  filing: filingOf({ library, titleItemId }),
  pictures: pictures === undefined ? UNASKED_PICTURES : { kind: PICTURES_KINDS.asked, ...pictures },
})

const fromV3 = (stored: V3Downloads): DownloadsState => ({
  ...stored,
  version: DOWNLOADS_VERSION,
  entries: stored.entries.map(entryFromV3),
})

/**
 * The outage retry's mark lasts one run of Raven, as the retry does: a launch reads every
 * queued file as plainly queued.
 */
const settledEntry = (entry: DownloadEntry): DownloadEntry =>
  isAfterOutage(entry) ? { ...entry, status: { kind: DOWNLOAD_STATUS_KINDS.queued } } : entry

const settled = (state: DownloadsState): DownloadsState => ({
  ...state,
  entries: state.entries.map(settledEntry),
})

const upgradeDownloads = (stored: Infer<typeof isStoredDownloads>): DownloadsState => {
  switch (stored.version) {
    case 1:
      return fromV3(
        fromV2({
          version: 2,
          entries: stored.entries.map((entry) => ({
            ...entry,
            pending: sharedPending(entry.pending),
          })),
          autoDeleteDefault: stored.autoDeleteDefault,
          owed: stored.owed.map((item) => ({ ...item, pending: sharedPending(item.pending) })),
        }),
      )
    case 2:
      return fromV3(fromV2(stored))
    case 3:
      return fromV3(stored)
    case DOWNLOADS_VERSION:
      return stored
    default: {
      const unreachable: never = stored
      return unreachable
    }
  }
}

export type DownloadsStore = JsonStore<DownloadsState>

export const DOWNLOADS_DEBOUNCE_MS = 1000

// The downloads, and whether an unreadable `downloads.json` was set aside to load them empty.
export type LoadedDownloads = { state: DownloadsState; wasSetAside: boolean }

type LoadDownloadsProps = {
  fs: StateFs
  file: string
  now: () => number
}

export const loadDownloads = async ({
  fs,
  file,
  now,
}: LoadDownloadsProps): Promise<LoadedDownloads> => {
  const read = await readJsonFile({ fs, file, now, guard: isStoredDownloads })
  switch (read.kind) {
    case JSON_READ_KINDS.read:
      return { state: settled(upgradeDownloads(read.value)), wasSetAside: false }
    case JSON_READ_KINDS.missing:
      return { state: EMPTY_DOWNLOADS, wasSetAside: false }
    case JSON_READ_KINDS.setAside:
      return { state: EMPTY_DOWNLOADS, wasSetAside: true }
    default: {
      const unreachable: never = read
      return unreachable
    }
  }
}
