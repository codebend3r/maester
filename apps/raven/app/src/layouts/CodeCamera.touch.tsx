import { CAMERA_SCAN_STATES } from '@raven/native/headless'
import { Suspense, lazy } from 'react'

import type { CodeCameraKit, CodeCameraProps } from '@/layouts/codeCameraKit'
import { useTouchFormStyles } from '@/layouts/formStyles'
import { Text } from '@/layouts/Text'

/*
 * Loaded only when a screen opens the camera, so the TV builds, which share this bundle and link
 * no camera, never load expo-camera.
 */
const CameraScanner = lazy(() =>
  import('@/layouts/CameraScanner').then(({ CameraScanner: Scanner }) => ({ default: Scanner })),
)

type StartingProps = Pick<CodeCameraProps, 'notes'>

/** What shows for the moment the camera's module takes to load. */
const Starting = ({ notes }: StartingProps) => {
  const formStyles = useTouchFormStyles()
  return <Text style={formStyles.note}>{notes[CAMERA_SCAN_STATES.starting]}</Text>
}

const CodeCamera = (props: CodeCameraProps) => (
  <Suspense fallback={<Starting notes={props.notes} />}>
    <CameraScanner {...props} />
  </Suspense>
)

export const touchCodeCamera: CodeCameraKit = { CodeCamera }
