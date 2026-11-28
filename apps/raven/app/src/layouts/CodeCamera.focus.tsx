import { CAMERA_SCAN_STATES } from '@raven/native/headless'

import type { CodeCameraKit, CodeCameraProps } from '@/layouts/codeCameraKit'
import { useTvFormStyles } from '@/layouts/formStyles'
import { Text } from '@/layouts/Text'

/** A TV's camera, which no screen opens: a TV has none, so the line says to type the code. */
const CodeCamera = ({ notes }: CodeCameraProps) => {
  const formStyles = useTvFormStyles()
  return <Text style={formStyles.note}>{notes[CAMERA_SCAN_STATES.unusable]}</Text>
}

export const focusCodeCamera: CodeCameraKit = { CodeCamera }
