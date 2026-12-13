import { Platform } from 'react-native'

import { handOffTransferFor } from '@/downloads/deviceDisk'
import { deviceActivity } from '@/servers/serverClient'

/**
 * The device's transfer: the hand-off on iOS, where the background session runs apart from the
 * app; Android's tasks run in the app alone.
 */
export const DEVICE_TRANSFER = handOffTransferFor({
  app: deviceActivity,
  hasBackgroundSession: Platform.select({ ios: true, default: false }),
  later: ({ run, ms }) => {
    setTimeout(run, ms)
  },
})
