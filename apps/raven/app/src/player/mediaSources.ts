import { accessTokenNow, apiFor, cookieJar, watchNetwork } from '@raven/native'
import { lastPerServer, mediaAccessFor, probeFetchOf } from '@raven/native/headless'

import { useAccountSession } from '@/account/session'
import { useAppPrefs } from '@/stores/appPrefs'

/**
 * Where the active server's videos play from, made once while it stays active, so its origins
 * are probed once and again only when the network changes; the last server's stops watching.
 * Each source reads Settings' away cap as it is asked for, so a change applies to the next one.
 */
export const mediaSourcesFor = lastPerServer({
  make: (server) =>
    mediaAccessFor({
      api: apiFor({ server, session: useAccountSession }),
      server,
      now: Date.now,
      probe: probeFetchOf({ fetch, clock: Date.now }),
      readCookies: () => cookieJar.read(server.id),
      readAccessToken: () => accessTokenNow({ session: useAccountSession }),
      watchNetwork,
      awayMaxHeight: () => useAppPrefs.getState().awayMaxHeight,
      // A warm-up only has the server open its session; the playlist itself is the player's to read.
      openMaster: async ({ uri, headers }) => {
        await fetch(uri, { headers, credentials: 'omit' })
      },
    }),
  drop: (sources) => sources.close(),
})
