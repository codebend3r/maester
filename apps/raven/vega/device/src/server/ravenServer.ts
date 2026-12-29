import { DEFAULT_SERVER_ORIGIN, isString } from '@raven/core'
import type { AppServer } from '@raven/native/account'

import { BYPASS_GLOBAL } from '@/server/bypassGlobal'

// What the entry set before the app loaded, read as untrusted: anything but a string is none.
const bypassed: unknown = Reflect.get(globalThis, BYPASS_GLOBAL)

const BYPASS_ORIGIN = isString(bypassed) ? bypassed : ''

/**
 * Whether this is a test build that names a server taking no sign-in, which the app then opens
 * straight to Home on. A real build names none, and asks for the account.
 */
export const IS_SIGN_IN_BYPASSED = BYPASS_ORIGIN !== ''

// The one server the app talks to: Raven at its public address, or the one a test build names.
export const RAVEN_SERVER: AppServer = {
  id: '7c1f4e2a-3b5d-4a6e-8f90-1a2b3c4d5e6f',
  name: 'Raven',
  origin: IS_SIGN_IN_BYPASSED ? BYPASS_ORIGIN : DEFAULT_SERVER_ORIGIN,
  addedAt: 0,
}
