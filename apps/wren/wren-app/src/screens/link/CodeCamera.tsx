import { CAMERA_SCAN_STATES, type CameraScanState, cameraScanStateOf } from '@raven/native/headless'
import { LINK_COPY } from '@raven/wren'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { useEffect, useState } from 'react'
import { Text, View, useWindowDimensions } from 'react-native'

import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { RADIUS, SPACE, TYPE } from '@/theme/wrenTokens'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  scanner: { gap: SPACE.s4 },
  note: { ...TYPE.body, color: colors.text2 },
  camera: {
    alignSelf: 'center',
    aspectRatio: 1,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    width: '100%',
  },
}))

// The share of the window's height the camera may take, so what is under it stays on the screen.
const CAMERA_HEIGHT_SHARE = 0.5

// What the line over the camera says as it starts, looks, or cannot look.
const CAMERA_NOTES = {
  [CAMERA_SCAN_STATES.starting]: LINK_COPY.starting,
  [CAMERA_SCAN_STATES.scanning]: LINK_COPY.scanNote,
  [CAMERA_SCAN_STATES.unusable]: LINK_COPY.noCamera,
} as const satisfies Record<CameraScanState, string>

type CodeCameraProps = {
  // Heard with the text of each QR code the camera reads.
  onScanned: (text: string) => void
}

/**
 * The camera, reading QR codes alone, once the system allows it. Wren on TV has no camera and
 * no such screen, so expo-camera is the phone and tablet app's alone.
 */
export function CodeCamera({ onScanned }: CodeCameraProps) {
  const styles = useStyles()
  const { height } = useWindowDimensions()
  const [permission, requestPermission] = useCameraPermissions()
  const [hasAsked, setAsked] = useState(false)
  const [hasFailed, setFailed] = useState(false)
  useEffect(() => {
    const answered = () => setAsked(true)
    requestPermission().then(answered, answered)
  }, [requestPermission])
  const state = cameraScanStateOf({ permission, hasAsked, hasFailed })
  return (
    <View style={styles.scanner}>
      <Text accessibilityLiveRegion="polite" style={styles.note}>
        {CAMERA_NOTES[state]}
      </Text>
      {state === CAMERA_SCAN_STATES.scanning && (
        <CameraView
          accessibilityLabel={LINK_COPY.camera}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          facing="back"
          onBarcodeScanned={({ data }) => onScanned(data)}
          onMountError={() => setFailed(true)}
          style={[styles.camera, { maxWidth: height * CAMERA_HEIGHT_SHARE }]}
        />
      )}
    </View>
  )
}
