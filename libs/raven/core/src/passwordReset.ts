import { HTTP_STATUSES, isServerErrorStatus } from '@shared/http'

/**
 * What asking Supabase Auth for a password reset email came to. `sent` is said for every address,
 * known or not, so the answer gives nothing away about who has an account; `needsEmail` is the
 * form's own, for a request made before an address was typed.
 */
export const RESET_NOTICES = {
  sent: 'sent',
  rateLimited: 'rateLimited',
  unreachable: 'unreachable',
  needsEmail: 'needsEmail',
} as const

export type ResetNotice = (typeof RESET_NOTICES)[keyof typeof RESET_NOTICES]

// What the request itself answers; `needsEmail` never leaves the form.
export type ResetOutcome = Exclude<ResetNotice, typeof RESET_NOTICES.needsEmail>

// Each app's words for what a reset request came to.
export type ResetNoticeCopy = Record<ResetNotice, string>

// Supabase Auth's route that emails a link to choose a new password.
export const RECOVER_PATH = '/auth/v1/recover'

type ResetOutcomeOfProps = {
  // The status Supabase Auth answered with; null, or 0 as its client says it, when nothing answered.
  status: number | null
}

/**
 * Reads the answer to a reset request. Only being asked too soon and being out of reach are told
 * apart: a refusal of the address itself reads as sent, as an address with no account does.
 */
export const resetOutcomeOf = ({ status }: ResetOutcomeOfProps): ResetOutcome => {
  if (status === null || status === 0 || isServerErrorStatus(status)) {
    return RESET_NOTICES.unreachable
  }
  if (status === HTTP_STATUSES.tooManyRequests) return RESET_NOTICES.rateLimited
  return RESET_NOTICES.sent
}
