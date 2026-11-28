/** Electron's name for a page's request to use a camera or a microphone, and the camera's kind. */
const MEDIA = { permission: 'media', video: 'video' } as const

type CameraRequestProps = {
  permission: string
  /** What a `media` request asks for; empty when Electron does not say. */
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
