import {
  ACCESS_REFUSALS,
  type AccessRefusal,
  type AccessRefusalReason,
  type ApiError,
  AUTH_REFUSALS,
  type AuthRefusal,
} from '@raven/core'
import { HTTP_STATUSES } from '@shared/http'

import type { AppServer } from '@/servers/serverList'

type ServerMessage = (name: string) => string

/** What a player says when the server refuses the account its media is played under. */
export const ACCOUNT_ACCESS_MESSAGES = {
  signInAgain: (name: string): string => `Sign in to ${name} again.`,
  removed: (name: string): string => `Your access to ${name} was removed.`,
  suspended: (name: string): string => `Your access to ${name} is suspended.`,
} as const

/**
 * The words for media the server refused the account for; null for `unavailable`, accounts being
 * down, which is an outage rather than a refusal of this one. An account sent back to waiting has
 * lost the access it had, as a revoked one has.
 */
const ACCOUNT_REFUSAL_MESSAGES = {
  [AUTH_REFUSALS.signedOut]: ACCOUNT_ACCESS_MESSAGES.signInAgain,
  [AUTH_REFUSALS.pending]: ACCOUNT_ACCESS_MESSAGES.removed,
  [AUTH_REFUSALS.revoked]: ACCOUNT_ACCESS_MESSAGES.removed,
  [AUTH_REFUSALS.notOwner]: ACCOUNT_ACCESS_MESSAGES.removed,
  [AUTH_REFUSALS.suspended]: ACCOUNT_ACCESS_MESSAGES.suspended,
  [AUTH_REFUSALS.unavailable]: null,
} as const satisfies Record<AuthRefusal['reason'], ServerMessage | null>

export const MEDIA_ACCESS_MESSAGES = {
  locked: (name: string): string => `This video's library on ${name} is locked.`,
  gone: (name: string): string => `${name} no longer has this video.`,
  unreachable: (name: string): string => `${name} can't be reached.`,
  unreadable: (name: string): string => `${name} sent something raven can't read.`,
  account: ACCOUNT_ACCESS_MESSAGES.signInAgain,
} as const satisfies Record<AccessRefusalReason, ServerMessage>

type AccessRefusalProps = {
  reason: AccessRefusalReason
  server: AppServer
}

export const accessRefusal = ({ reason, server }: AccessRefusalProps): AccessRefusal => ({
  ok: false,
  reason,
  message: MEDIA_ACCESS_MESSAGES[reason](server.name),
})

type AccountRefusalOfProps = { error: ApiError; server: AppServer }

/**
 * A `401` or `403` to a ticket is the account's refusal, in raven player's words; the server's
 * fetch has already refreshed the token once for the first. Accounts being down is an outage.
 */
export const accountRefusalOf = ({ error, server }: AccountRefusalOfProps): AccessRefusal => {
  const reason =
    error.refusal?.reason ??
    (error.status === HTTP_STATUSES.unauthorized ? AUTH_REFUSALS.signedOut : AUTH_REFUSALS.revoked)
  const message = ACCOUNT_REFUSAL_MESSAGES[reason]
  return message === null
    ? accessRefusal({ reason: ACCESS_REFUSALS.unreachable, server })
    : { ok: false, reason: ACCESS_REFUSALS.account, message: message(server.name) }
}
