import { QR_COLOURS, qrDrawingOf } from '@/lib/qrDrawing'

// The role that has the drawing read as one picture, by its label.
const IMAGE_ROLE = 'img'

type QrCodeProps = {
  value: string
  // What the code is called aloud.
  label: string
}

/**
 * A QR code a phone's camera reads off the screen, with the quiet margin round it. It fills the
 * box its container gives it, which sets its size.
 */
export function QrCode({ value, label }: QrCodeProps) {
  const { size, path } = qrDrawingOf(value)
  return (
    <svg
      aria-label={label}
      height="100%"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an inline drawing read by its name has no img tag to be
      role={IMAGE_ROLE}
      shapeRendering="crispEdges"
      viewBox={`0 0 ${size} ${size}`}
      width="100%"
    >
      <rect fill={QR_COLOURS.light} height={size} width={size} />
      <path d={path} fill={QR_COLOURS.dark} />
    </svg>
  )
}
