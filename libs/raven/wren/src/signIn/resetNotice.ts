import { RESET_NOTICES, type ResetNotice, type ResetOutcome } from '@raven/core'

import { SIGN_IN_COPY } from '@/copy/screens'

// What each answer to "Forgot password?" says in Wren, and whether it reads as something gone wrong.
const RESET_BANNERS = {
  [RESET_NOTICES.sent]: { text: SIGN_IN_COPY.resetSent, isAlert: false },
  [RESET_NOTICES.rateLimited]: { text: SIGN_IN_COPY.resetRateLimited, isAlert: true },
  [RESET_NOTICES.unreachable]: { text: SIGN_IN_COPY.unreachable, isAlert: true },
} as const satisfies Record<ResetOutcome, { text: string; isAlert: boolean }>

type ResetBanner = (typeof RESET_BANNERS)[ResetOutcome]

// What "Forgot password?" puts on the screen: the email field's own line, or the banner over the button.
type ResetNoticeShown = { email: string | null; banner: ResetBanner | null }

const NOTHING: ResetNoticeShown = { email: null, banner: null }

type ResetNoticeOfProps = { notice: ResetNotice | null; email: string }

/**
 * Reads what the last "Forgot password?" came to onto the screen. Asked with no address typed, it
 * marks the email field until something is typed in it; every answer of the request is a banner.
 */
export const resetNoticeOf = ({ notice, email }: ResetNoticeOfProps): ResetNoticeShown => {
  if (notice === null) return NOTHING
  if (notice === RESET_NOTICES.needsEmail) {
    return { email: email.trim() === '' ? SIGN_IN_COPY.enterEmail : null, banner: null }
  }
  return { email: null, banner: RESET_BANNERS[notice] }
}
