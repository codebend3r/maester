import { QR_COLOURS, qrRunsOf } from '@raven/ui/deviceSignIn'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'

type QrCodeProps = {
  value: string
  // The widest the square may be, its quiet margin included.
  size: number
  label: string
}

/**
 * A QR code a phone's camera reads off the TV, drawn in plain boxes since the app has no SVG.
 * Every module is a whole number of points, so no seam of light shows between two dark ones.
 */
export const QrCode = ({ value, size, label }: QrCodeProps) => {
  const code = useMemo(() => qrRunsOf(value), [value])
  const unit = Math.floor(size / code.size)
  const side = unit * code.size
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.square, { width: side, height: side }]}
    >
      {code.runs.map(({ x, y, length }) => (
        <View
          key={`${x} ${y}`}
          style={[
            styles.run,
            { left: x * unit, top: y * unit, width: length * unit, height: unit },
          ]}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  square: { backgroundColor: QR_COLOURS.light },
  run: { position: 'absolute', backgroundColor: QR_COLOURS.dark },
})
