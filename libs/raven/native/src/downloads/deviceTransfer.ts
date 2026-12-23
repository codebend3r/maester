import { Platform } from 'react-native'

import {
  type HandOffDevice,
  deviceDiskFor,
  handOffTransferFor,
  pictureTransferFor,
} from '@/downloads/deviceDisk'
import { deviceActivity } from '@/servers/serverClient'

const later: HandOffDevice['later'] = ({ run, ms }) => {
  setTimeout(run, ms)
}

/**
 * The device's transfer: the hand-off on iOS, where the background session runs apart from the
 * app; Android's tasks run in the app alone.
 */
const DEVICE_TRANSFER = handOffTransferFor({
  app: deviceActivity,
  hasBackgroundSession: Platform.select({ ios: true, default: false }),
  later,
})

/**
 * The downloads' disk every phone app writes to: each file through a download task that moves to
 * iOS's background session while the app is away or the screen is off.
 */
export const deviceDisk = deviceDiskFor({
  transfer: DEVICE_TRANSFER,
  pictureTransfer: pictureTransferFor({ later }),
})
