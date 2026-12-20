import Svg, { Path, Rect } from 'react-native-svg'

import { QR_COLOURS, qrDrawingOf } from '@raven/ui/headless'

type QrCodeProps = {
  value: string
  // The side of the whole square, margin included.
  size: number
  label: string
}

// A QR code a phone's camera reads off the TV, with the quiet margin round it.
export const QrCode = ({ value, size, label }: QrCodeProps) => {
  const drawing = qrDrawingOf(value)
  return (
    <Svg
      accessibilityLabel={label}
      accessible
      height={size}
      viewBox={`0 0 ${drawing.size} ${drawing.size}`}
      width={size}
    >
      <Rect fill={QR_COLOURS.light} height={drawing.size} width={drawing.size} />
      <Path d={drawing.path} fill={QR_COLOURS.dark} />
    </Svg>
  )
}
