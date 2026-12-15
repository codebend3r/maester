import { ApiError } from '@raven/core'
import { HTTP_STATUSES } from '@shared/http'

// What Wren says when something it asked Raven for failed and Raven gave no reason of its own.
export const FAILURE_COPY = {
  unreachable: "Couldn't reach Raven. Check your connection and try again.",
  refused: 'Raven turned that down. Sign in again and try once more.',
  missing: "That isn't on Raven any more.",
  failed: 'Something went wrong. Try again.',
} as const

type FailureCopy = (typeof FAILURE_COPY)[keyof typeof FAILURE_COPY]

// What a refusal by status says, in Wren's words over whatever the server wrote.
const STATUS_COPY: ReadonlyMap<number, FailureCopy> = new Map([
  [HTTP_STATUSES.unauthorized, FAILURE_COPY.refused],
  [HTTP_STATUSES.forbidden, FAILURE_COPY.refused],
  [HTTP_STATUSES.notFound, FAILURE_COPY.missing],
])

// A 4xx answer: Raven refused what was asked and its message says why (a name taken, a field wrong).
const isClientRefusal = (status: number): boolean =>
  status >= HTTP_STATUSES.badRequest && status < HTTP_STATUSES.internalServerError

/**
 * What a failure says to the listener: a server out of reach, a call refused or a thing gone in
 * Wren's words, any other refusal in the words Raven answered with (a playlist name taken), and
 * anything else, a server fault or a thrown value alike, as `failed`.
 */
export const failureCopyOf = (error: unknown): string => {
  if (!(error instanceof ApiError)) return FAILURE_COPY.failed
  if (error.isServerUnreachable) return FAILURE_COPY.unreachable
  const statusCopy = STATUS_COPY.get(error.status)
  if (statusCopy !== undefined) return statusCopy
  if (isClientRefusal(error.status) && error.message !== '') return error.message
  return FAILURE_COPY.failed
}
