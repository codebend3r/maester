import { createApiClient, isString } from '@raven/core'

import { BYPASS_GLOBAL } from '@/server/bypassGlobal'

// What the entry set before the app loaded, read as untrusted: anything but a string is none.
const bypassed: unknown = Reflect.get(globalThis, BYPASS_GLOBAL)

const BYPASS_ORIGIN = isString(bypassed) ? bypassed : ''

/**
 * Whether this is a test build that names a server taking no sign-in, which the app then opens
 * straight to Home on. A real build names none until device sign-in lands, and says so.
 */
export const IS_SIGN_IN_BYPASSED = BYPASS_ORIGIN !== ''

// Every call to the server, on React Native's own fetch.
export const api = createApiClient({
  baseUrl: BYPASS_ORIGIN,
  fetch: (url, init) => fetch(url, init),
})

export type Api = typeof api
