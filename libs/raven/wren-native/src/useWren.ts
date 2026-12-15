import { apiFor } from '@raven/native'
import { type AppServer, lastPerServer } from '@raven/native/headless'
import { ravenQueriesFor } from '@raven/ui/headless'
import type { WrenClient } from '@raven/wren-data'
import { useMemo } from 'react'

import { useWrenAccount } from '@/session'
import { useActiveServer } from '@/stores/activeServer'

/**
 * Everything the screens ask Raven through: the active server, its client and its queries, and
 * the server's id, which the device keeps its song progress under.
 */
export type WrenSession = WrenClient & { server: AppServer }

const wrenSessionFor = lastPerServer({
  make: (server): WrenSession => {
    const api = apiFor({ server, session: useWrenAccount })
    return { server, api, queries: ravenQueriesFor(api), serverId: server.id }
  },
})

/**
 * The active server's client and queries, made once while it stays active; null until a
 * server is. Wren talks to Raven alone, so there is one.
 */
export const useWren = (): WrenSession | null => {
  const server = useActiveServer(
    (state) => state.servers.find(({ id }) => id === state.activeId) ?? null,
  )
  // The client is made once per server, but the server's name may change while it stays active.
  return useMemo(() => (server === null ? null : { ...wrenSessionFor(server), server }), [server])
}
