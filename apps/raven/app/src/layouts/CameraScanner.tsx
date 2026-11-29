import { CAMERA_SCAN_STATES, cameraScanStateOf } from '@raven/native/headless'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import type { CodeCameraProps } from '@/layouts/codeCameraKit'
import { useTouchFormStyles } from '@/layouts/formStyles'
import { Text } from '@/layouts/Text'
import { SIZES } from '@/theme/appTheme'

/**
 * expo-camera's view, reading QR codes alone. It is the one module that loads expo-camera, and
 * only `CodeCamera.touch` loads it, once a screen opens the camera: a TV links no camera, and
 * loading the module there would throw for the missing native view.
 */
export const CameraScanner = ({ onScanned, notes, name }: CodeCameraProps) => {
  const formStyles = useTouchFormStyles()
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
      <Text accessibilityLiveRegion="polite" style={formStyles.note}>
        {notes[state]}
      </Text>
      {state === CAMERA_SCAN_STATES.scanning && (
        <CameraView
          accessibilityLabel={name}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          facing="back"
          onBarcodeScanned={({ data }) => onScanned(data)}
          onMountError={() => setFailed(true)}
          style={styles.camera}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  scanner: { gap: SIZES.space3 },
  camera: { aspectRatio: 1, borderRadius: SIZES.radius, overflow: 'hidden', width: '100%' },
})
