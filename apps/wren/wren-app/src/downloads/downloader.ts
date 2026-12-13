import { DEVICE_TRANSFER, deviceDiskFor } from '@raven/native'

/**
 * The downloads' disk: `@raven/native`'s, each track's own file through a download task that
 * moves to iOS's background session while the app is away or the screen is off.
 */
export const deviceDisk = deviceDiskFor({ transfer: DEVICE_TRANSFER })
