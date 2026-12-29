/**
 * Signing in by a code a phone scans, for an app that installs no router and no store: Raven on
 * Fire TV's Vega OS. The rest is in `headless.ts`, which reaches both.
 */
export {
  DEVICE_LINK_STATES,
  DEVICE_SCAN_COPY,
  type DeviceLink,
  LINK_SITES,
  type LinkSite,
  type OpenedDeviceSignIn,
  type ScanPanelProps,
  openDeviceSignInFor,
  scanNoteFor,
} from '@/lib/deviceLink'
export { useDeviceLink } from '@/lib/useDeviceLink'
export { QR_COLOURS, qrRunsOf } from '@/lib/qrDrawing'
