import { fileURLToPath } from 'node:url'

/*
 * What a Mac build needs for the camera that reads a TV's QR code: the usage string macOS shows
 * as it asks, and, under the hardened runtime a Developer ID build runs in, the camera
 * entitlement beside Electron's own `allow-jit`. The plist sits beside `src` and `dist` alike.
 */
export const MAC_ENTITLEMENTS = fileURLToPath(
  new URL('../resources/entitlements.mac.plist', import.meta.url),
)

type MacInfoForProps = { appName: string }

/** The keys an app adds to its Info.plist, `extendInfo` in Forge's packager config. */
export const macInfoFor = ({ appName }: MacInfoForProps) => ({
  NSCameraUsageDescription: `${appName} uses the camera only to read the QR code a TV shows, to sign that TV in.`,
})
