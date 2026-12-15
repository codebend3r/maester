// Electron's name for a page's request to use a camera or a microphone, and the camera's kind.
const MEDIA = { permission: 'media', video: 'video' } as const

// The permissions a desktop app's page may have; Electron names permissions as plain strings.
export const PERMISSIONS = {
  fullscreen: 'fullscreen',
  // The web apps' Copy buttons write with the Clipboard API.
  clipboardWrite: 'clipboard-sanitized-write',
} as const

const ALLOWED_PERMISSIONS: ReadonlySet<string> = new Set(Object.values(PERMISSIONS))

type CameraRequestProps = {
  permission: string
  // What a `media` request asks for; empty when Electron does not say.
  mediaTypes: readonly string[]
}

/**
 * A request for the camera alone, which a page makes to read the QR code a TV shows when it
 * signs the TV in; a request that also asks for the microphone, or names nothing, is not one.
 */
export const isCameraRequest = ({ permission, mediaTypes }: CameraRequestProps): boolean =>
  permission === MEDIA.permission &&
  mediaTypes.length > 0 &&
  mediaTypes.every((type) => type === MEDIA.video)

type PermissionAsk = {
  permission: string
  // What a `media` request asks for; left out for every other permission.
  mediaTypes?: readonly string[]
}

// What the page may use: its own few permissions, and the camera alone to scan a TV's QR code.
export const isPermissionAllowed = ({ permission, mediaTypes = [] }: PermissionAsk): boolean =>
  ALLOWED_PERMISSIONS.has(permission) || isCameraRequest({ permission, mediaTypes })
