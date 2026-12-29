import { createApiClient } from '@raven/core'
import { accessTokenNow, refreshingFetch } from '@raven/native/account'

import { useAccountSession } from '@/account/session'
import { RAVEN_SERVER } from '@/server/ravenServer'

/**
 * Every call to the server, on React Native's own fetch, carrying the signed-in account's token.
 * One the server no longer takes is renewed once and the call made again.
 */
export const api = createApiClient({
  baseUrl: RAVEN_SERVER.origin,
  accessToken: () => accessTokenNow({ session: useAccountSession }),
  fetch: refreshingFetch({
    fetch: (url, init) => fetch(url, init),
    refresh: () => useAccountSession.getState().refresh(),
  }),
})

export type Api = typeof api
