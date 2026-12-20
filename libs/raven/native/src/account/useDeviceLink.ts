import type { DeviceSession } from '@raven/core'
import { useDeviceLink as useSharedDeviceLink } from '@raven/ui/headless'
import { useCallback } from 'react'

import { openDeviceSignIn } from '@/account/deviceLink'
import type { LinkSite } from '@/account/supabaseAuth'
import { openFetch } from '@/servers/serverFetch'

type UseDeviceLinkProps = {
  // The raven server the account signs in to.
  origin: string
  // What the TV calls itself to whoever approves its code; undefined asks for no code.
  deviceName: string | undefined
  // Whose web app the code opens on the phone that scans it.
  site: LinkSite
  // Whether the screen is asking for the account, the only step a code is offered on.
  isAsking: boolean
  onApproved: (session: DeviceSession) => void
}

// A TV's or a tablet's code to scan, against the server it signs in to.
export const useDeviceLink = ({
  origin,
  deviceName,
  site,
  isAsking,
  onApproved,
}: UseDeviceLinkProps) => {
  // A new server, site or name starts over with a new code.
  const open = useCallback(
    () =>
      deviceName === undefined
        ? Promise.resolve(null)
        : openDeviceSignIn({ origin, deviceName, site, fetch: openFetch }),
    [origin, deviceName, site],
  )
  return useSharedDeviceLink({ open, isAsking: isAsking && deviceName !== undefined, onApproved })
}
