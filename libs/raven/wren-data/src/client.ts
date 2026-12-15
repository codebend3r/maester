import type { ApiClient } from '@raven/core'
import type { RavenQueries } from '@raven/ui/headless'

/**
 * What every Wren asks Raven through: its client, its queries, and the id this device keeps the
 * server's song progress under. The web builds one for the page's own Raven; the apps on React
 * Native one per active server.
 */
export type WrenClient = { api: ApiClient; queries: RavenQueries; serverId: string }
