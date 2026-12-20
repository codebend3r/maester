import { LINK_SITES, type OpenedDeviceSignIn, openDeviceSignInFor } from '@raven/ui/headless'
import type { QueryClient } from '@tanstack/react-query'
import { authConfigQuery } from '@/lib/queries'

type OpenSignInByCodeProps = {
  queryClient: QueryClient
  // What the phone approving the code is told is asking, as "Raven on Mac".
  deviceName: string
}

/**
 * Starts a code to scan against the server's own Supabase project, which a phone signed in to
 * Raven's web app approves. Null where accounts are off or out of reach, so no code shows.
 */
export const openSignInByCode = async ({
  queryClient,
  deviceName,
}: OpenSignInByCodeProps): Promise<OpenedDeviceSignIn | null> =>
  openDeviceSignInFor({
    config: await queryClient.fetchQuery(authConfigQuery).catch(() => null),
    site: LINK_SITES.raven,
    deviceName,
    fetch: (url, init) => window.fetch(url, init),
  })
