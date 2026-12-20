import { LINK_SITES, type OpenedDeviceSignIn, openDeviceSignInFor } from '@raven/ui/headless'
import { SIGN_IN_COPY } from '@raven/wren'
import { queries } from '@/lib/queries'
import { queryClient } from '@/lib/queryClient'

/**
 * Starts Wren for Mac's code to scan against the Raven it plays from, opening Wren's web app on
 * the phone; null where accounts are off or out of reach.
 */
export const openMacSignIn = async (): Promise<OpenedDeviceSignIn | null> =>
  openDeviceSignInFor({
    config: await queryClient.fetchQuery(queries.authConfigQuery).catch(() => null),
    site: LINK_SITES.wren,
    deviceName: SIGN_IN_COPY.macName,
    fetch: (url, init) => window.fetch(url, init),
  })
