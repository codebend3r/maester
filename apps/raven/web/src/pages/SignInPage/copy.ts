import { COMPUTER_NAMES, DESKTOP_PLATFORMS } from '@raven/core'
import { scanNoteFor } from '@raven/ui/deviceSignIn'
import { APP_HOSTS } from '@/stores/appHost'

export const SIGN_IN_COPY = {
  wrongCredentials: 'Email or password is wrong.',
  unconfirmed: 'Confirm your email to sign in.',
  failed: 'Sign in failed. Try again.',
  title: 'Sign in to watch',
  password: 'Password',
  resendConfirmation: 'Resend confirmation email',
  checkEmail: 'Check your email',
  confirmationSent: 'Confirmation email sent.',
  forgot: 'Forgot password?',
  signingIn: 'Signing in…',
  newToRaven: 'New to Raven?',
  createAccount: 'Create an account',
} as const

/**
 * The code to scan's words, by where the page runs: what the phone approving it is told is
 * asking, and the note over the code. A browser may be on a phone itself, so its note asks for a
 * phone already signed in rather than for "your phone".
 */
export const SCAN_COPY = {
  [DESKTOP_PLATFORMS.mac]: {
    deviceName: 'Raven on Mac',
    note: scanNoteFor(COMPUTER_NAMES[DESKTOP_PLATFORMS.mac]),
  },
  [DESKTOP_PLATFORMS.windows]: {
    deviceName: 'Raven on Windows',
    note: scanNoteFor(COMPUTER_NAMES[DESKTOP_PLATFORMS.windows]),
  },
  [APP_HOSTS.browser]: {
    deviceName: 'Raven on the web',
    note: 'Scan the code with a phone already signed in, then approve this browser. No typing.',
  },
} as const
