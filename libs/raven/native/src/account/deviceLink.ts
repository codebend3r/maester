import type { FetchLike } from '@raven/core'
import { type LinkSite, type OpenedDeviceSignIn, openDeviceSignInFor } from '@raven/ui/deviceSignIn'

import { readAuthConfig } from '@/account/supabaseAuth'

export {
  DEVICE_LINK_STATES,
  DEVICE_SCAN_COPY,
  type DeviceLink,
  type ScanPanelProps,
} from '@raven/ui/deviceSignIn'

type OpenDeviceSignInProps = {
  // The Raven server the account signs in to, whose auth config names the database and the web.
  origin: string
  // What the approver is shown, as "Raven on Apple TV".
  deviceName: string
  site: LinkSite
  fetch: FetchLike
}

// `watchDeviceSignIn`'s `open` against the server's own config, read afresh for each code.
export const openDeviceSignIn = async ({
  origin,
  ...rest
}: OpenDeviceSignInProps): Promise<OpenedDeviceSignIn | null> => {
  const config = await readAuthConfig({ origin }).catch(() => null)
  return openDeviceSignInFor({ config, ...rest })
}
