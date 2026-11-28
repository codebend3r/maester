/** Where a camera reading a TV's QR code stands. */
export const CAMERA_SCAN_STATES = {
  /** Asking for the camera, or waiting for the system's answer. */
  starting: 'starting',
  scanning: 'scanning',
  /** Refused, or no camera would start: the code is typed instead. */
  unusable: 'unusable',
} as const

export type CameraScanState = (typeof CAMERA_SCAN_STATES)[keyof typeof CAMERA_SCAN_STATES]

/** What the system has said about the camera, as expo-camera's permission hook reports it. */
type CameraPermission = { granted: boolean; canAskAgain: boolean }

type CameraScanStateOfProps = {
  /** Null until the system has been read. */
  permission: CameraPermission | null
  /** Whether the ask for the camera has been answered. */
  hasAsked: boolean
  /** Whether the camera failed to start once allowed, as on a device with none. */
  hasFailed: boolean
}

/** The camera's state, from the permission, the ask and whether it started. */
export const cameraScanStateOf = ({
  permission,
  hasAsked,
  hasFailed,
}: CameraScanStateOfProps): CameraScanState => {
  if (hasFailed) return CAMERA_SCAN_STATES.unusable
  if (permission !== null && permission.granted) return CAMERA_SCAN_STATES.scanning
  const canStillAsk = permission === null || permission.canAskAgain
  return !hasAsked && canStillAsk ? CAMERA_SCAN_STATES.starting : CAMERA_SCAN_STATES.unusable
}
