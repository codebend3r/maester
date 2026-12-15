import type { WrenClient } from '@raven/wren-data'
import { api } from '@/lib/api'
import { queries } from '@/lib/queries'
import { serverAddress } from '@/lib/serverAddress'

/**
 * The page's one client for `@raven/wren-data`'s hooks: Raven on the page's own origin, its
 * queries, and the address the songs' progress is kept under, read afresh each time, since Wren
 * for Mac names its server once the page has loaded.
 */
export const wrenClient: WrenClient = {
  api,
  queries,
  get serverId() {
    return serverAddress()
  },
}
