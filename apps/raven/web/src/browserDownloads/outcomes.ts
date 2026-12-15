import { HTTP_STATUSES } from '@shared/http'
import { ApiError, LOCKED_STATUS, PAUSE_REASONS, type PauseReason } from '@raven/core'
import { DiskFullError } from '@/browserDownloads/disk'
import { BROWSER_FAIL_REASONS, type BrowserFailure } from '@/browserDownloads/entries'

// How one run of a download ended.
export const OUTCOMES = {
  ready: 'ready',
  failed: 'failed',
  paused: 'paused',
  stalled: 'stalled',
  aborted: 'aborted',
} as const

export type Outcome =
  | { kind: typeof OUTCOMES.ready }
  | { kind: typeof OUTCOMES.failed; failure: BrowserFailure }
  | { kind: typeof OUTCOMES.paused; reason: PauseReason }
  | { kind: typeof OUTCOMES.stalled }
  | { kind: typeof OUTCOMES.aborted }

export const READY = { kind: OUTCOMES.ready } as const satisfies Outcome
export const STALLED = { kind: OUTCOMES.stalled } as const satisfies Outcome
export const ABORTED = { kind: OUTCOMES.aborted } as const satisfies Outcome

// The browser has no more room: the download waits for the viewer to make some.
export const DISK_FULL = {
  kind: OUTCOMES.paused,
  reason: PAUSE_REASONS.noSpace,
} as const satisfies Outcome

// Why the server would not send a file; null for an answer with bytes.
export const refusalOf = (status: number): BrowserFailure | null => {
  if (status === HTTP_STATUSES.ok || status === HTTP_STATUSES.partialContent) return null
  if (status === HTTP_STATUSES.unauthorized || status === HTTP_STATUSES.forbidden)
    return { reason: BROWSER_FAIL_REASONS.account }
  if (status === HTTP_STATUSES.notFound) return { reason: BROWSER_FAIL_REASONS.gone }
  if (status === LOCKED_STATUS) return { reason: BROWSER_FAIL_REASONS.locked }
  return { reason: BROWSER_FAIL_REASONS.answered, status }
}

// Why a step threw: no room, a refusal the server worded, or no answer at all.
export const outcomeOfError = (error: unknown): Outcome => {
  if (error instanceof DiskFullError) return DISK_FULL
  const isRefusal =
    error instanceof ApiError &&
    !error.isServerUnreachable &&
    error.status < HTTP_STATUSES.internalServerError
  return isRefusal
    ? {
        kind: OUTCOMES.failed,
        failure: { reason: BROWSER_FAIL_REASONS.other, message: error.message },
      }
    : STALLED
}
