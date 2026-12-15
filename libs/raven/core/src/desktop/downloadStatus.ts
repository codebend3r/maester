import { DOWNLOAD_STATUS_KINDS } from '@/desktop/downloads'
import { type Infer, isNumber, isString, object, oneOf } from '@/schema'

/**
 * A download's status as a host keeps it, Raven's main and the browser alike: why one stopped is
 * a reason, never words, and the Downloads page's words are built from it as it reads them. The
 * moves between statuses are pure, so every host walks a download the same way.
 */

// Why a download waits paused: the viewer paused it, or the queue did for the disk, a relock or an outage.
export const PAUSE_REASONS = {
  viewer: 'viewer',
  noSpace: 'noSpace',
  relocked: 'relocked',
  unreachable: 'unreachable',
} as const

export const isPauseReason = oneOf(Object.values(PAUSE_REASONS))

export type PauseReason = Infer<typeof isPauseReason>

/**
 * Why a download failed. `account` keeps why the server refused the account and `other` its own
 * words; every other reason says it all.
 */
export const FAIL_REASONS = {
  noSpace: 'noSpace',
  changed: 'changed',
  unreachable: 'unreachable',
  gone: 'gone',
  account: 'account',
  other: 'other',
} as const

export const QUEUED_STATUS = object({ kind: oneOf([DOWNLOAD_STATUS_KINDS.queued]) })
export const DOWNLOADING_STATUS = object({
  kind: oneOf([DOWNLOAD_STATUS_KINDS.downloading]),
  bytes: isNumber,
})
export const PAUSED_STATUS = object({
  kind: oneOf([DOWNLOAD_STATUS_KINDS.paused]),
  bytes: isNumber,
  reason: isPauseReason,
})
export const READY_STATUS = object({ kind: oneOf([DOWNLOAD_STATUS_KINDS.ready]) })

// A failure in the server's own words, which no reason names.
export const OTHER_FAILURE = object({ reason: oneOf([FAIL_REASONS.other]), message: isString })

// What every failed status keeps besides why: the kind, and the bytes already on disk.
export const FAILED_FIELDS = { kind: oneOf([DOWNLOAD_STATUS_KINDS.failed]), bytes: isNumber }

type Queued = Infer<typeof QUEUED_STATUS>

type Ready = Infer<typeof READY_STATUS>

type Downloading = Infer<typeof DOWNLOADING_STATUS>

type Paused = Infer<typeof PAUSED_STATUS>

/**
 * A kept status whose failure carries `F`, the reason and what it needs: each host has failures
 * of its own (Raven's main keeps why an account was refused, the browser an HTTP status).
 */
export type KeptStatus<F extends { reason: string }> =
  | Queued
  | Downloading
  | Paused
  | (F & { kind: typeof DOWNLOAD_STATUS_KINDS.failed; bytes: number })
  | Ready

// What `bytesOf` reads: a status with the bytes each kind holds, and the whole size.
type BytesOfProps = {
  status:
    | Queued
    | Ready
    | {
        kind:
          | typeof DOWNLOAD_STATUS_KINDS.downloading
          | typeof DOWNLOAD_STATUS_KINDS.paused
          | typeof DOWNLOAD_STATUS_KINDS.failed
        bytes: number
      }
  size: number
}

// What is on disk: the whole size when ready, else what the status says it has.
export const bytesOf = ({ status, size }: BytesOfProps): number => {
  switch (status.kind) {
    case DOWNLOAD_STATUS_KINDS.queued:
      return 0
    case DOWNLOAD_STATUS_KINDS.ready:
      return size
    case DOWNLOAD_STATUS_KINDS.downloading:
    case DOWNLOAD_STATUS_KINDS.paused:
    case DOWNLOAD_STATUS_KINDS.failed:
      return status.bytes
    default: {
      const unreachable: never = status
      return unreachable
    }
  }
}

type IsUnderWayProps = { status: { kind: string } }

// Whether a file waits to start or is fetching: what the queue still has to do.
export const isUnderWay = ({ status }: IsUnderWayProps): boolean =>
  status.kind === DOWNLOAD_STATUS_KINDS.queued || status.kind === DOWNLOAD_STATUS_KINDS.downloading

// A queued file's start: it fetches from nothing; any other status stands.
export const startedFrom = <S extends KeptStatus<{ reason: string }>>(status: S): S | Downloading =>
  status.kind === DOWNLOAD_STATUS_KINDS.queued
    ? { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 0 }
    : status

type AdvancedFromProps<S> = { status: S; bytes: number }

// A fetching file with `bytes` on disk; the very same status when nothing moved or it is not fetching.
export const advancedFrom = <S extends KeptStatus<{ reason: string }>>({
  status,
  bytes,
}: AdvancedFromProps<S>): S | Downloading =>
  status.kind === DOWNLOAD_STATUS_KINDS.downloading && status.bytes !== bytes
    ? { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes }
    : status

type PausedForProps = Pick<BytesOfProps, 'size'> & {
  status: KeptStatus<{ reason: string }>
  reason: PauseReason
}

// The file waits paused for `reason`, keeping what it has on disk.
export const pausedFor = ({ status, size, reason }: PausedForProps): Paused => ({
  kind: DOWNLOAD_STATUS_KINDS.paused,
  bytes: bytesOf({ status, size }),
  reason,
})

// A paused or failed file goes back in the queue; any other status stands.
export const resumedFrom = <S extends KeptStatus<{ reason: string }>>(status: S): S | Queued =>
  status.kind === DOWNLOAD_STATUS_KINDS.paused || status.kind === DOWNLOAD_STATUS_KINDS.failed
    ? { kind: DOWNLOAD_STATUS_KINDS.queued }
    : status

type FailedWithProps<F extends { reason: string }> = Pick<BytesOfProps, 'size'> & {
  status: KeptStatus<F>
  failure: F
}

// The file failed for `failure`, keeping what it has on disk; a ready file stays ready, its video in place.
export const failedWith = <F extends { reason: string }>({
  status,
  size,
  failure,
}: FailedWithProps<F>): KeptStatus<F> =>
  status.kind === DOWNLOAD_STATUS_KINDS.ready
    ? status
    : { ...failure, kind: DOWNLOAD_STATUS_KINDS.failed, bytes: bytesOf({ status, size }) }

// A download cut off by a closed app or tab was on its way: it reads back as waiting its turn.
export const settledFrom = <S extends KeptStatus<{ reason: string }>>(status: S): S | Queued =>
  status.kind === DOWNLOAD_STATUS_KINDS.downloading
    ? { kind: DOWNLOAD_STATUS_KINDS.queued }
    : status
