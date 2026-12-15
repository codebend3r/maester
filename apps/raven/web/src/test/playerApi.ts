import { createApiClient } from '@raven/core'

// A client over the page's fetch, with none of the app's server switching or sign-in, for the player's own tests.
export const api = createApiClient({ fetch: (url, init) => window.fetch(url, init) })
