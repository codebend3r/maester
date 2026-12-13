import { DEVICE_TRANSFER, deviceDiskFor } from '@raven/native'

/**
 * The downloads' disk: `@raven/native`'s, each file through a download task that moves to iOS's
 * background session while the app is away, cancelled by its signal and read as it comes in.
 */
export const deviceDisk = deviceDiskFor({ transfer: DEVICE_TRANSFER })
