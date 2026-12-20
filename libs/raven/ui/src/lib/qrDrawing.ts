import { encode } from 'uqr'

// The light margin a scanner needs round a code, in modules, as the QR standard asks.
const QUIET_ZONE = 4

// A camera reads contrast, not a palette, so a code is black on white under every theme.
export const QR_COLOURS = { dark: '#000000', light: '#ffffff' } as const

/**
 * A QR code as one SVG path over a square of `size` units, a unit a module, its quiet margin
 * included: a renderer lays the light square, then the path, over a `0 0 size size` view box.
 */
export type QrDrawing = { size: number; path: string }

/**
 * The QR code holding `value`, at the middle error correction level: a TV shows it large and
 * clean, so the smaller, coarser code that level gives scans from farther off than a denser one.
 */
export const qrDrawingOf = (value: string): QrDrawing => {
  const { size, data } = encode(value, { ecc: 'M', border: QUIET_ZONE })
  const path = data
    .flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : '')))
    .join('')
  return { size, path }
}
