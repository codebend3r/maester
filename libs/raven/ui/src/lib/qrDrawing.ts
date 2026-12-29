import { encode } from 'uqr'

// The light margin a scanner needs round a code, in modules, as the QR standard asks.
const QUIET_ZONE = 4

// A camera reads contrast, not a palette, so a code is black on white under every theme.
export const QR_COLOURS = { dark: '#000000', light: '#ffffff' } as const

// Dark modules side by side in one row, in modules from the square's top left corner.
type QrRun = { x: number; y: number; length: number }

type RunsInRowProps = { row: readonly boolean[]; y: number }

// One row's dark runs, each as long as it goes before a light module.
const runsInRow = ({ row, y }: RunsInRowProps): QrRun[] =>
  row.reduce<QrRun[]>((runs, isDark, x) => {
    if (!isDark) return runs
    const last = runs.at(-1)
    return last !== undefined && last.x + last.length === x
      ? [...runs.slice(0, -1), { ...last, length: last.length + 1 }]
      : [...runs, { x, y, length: 1 }]
  }, [])

type QrRuns = { size: number; runs: QrRun[] }

/**
 * The QR code holding `value` as runs of dark modules, for an app that draws with plain boxes and
 * has no SVG: a light square of `size` modules a side, its quiet margin included, and a dark box
 * a run. It has the middle error correction level: a TV shows it large and clean, so the smaller,
 * coarser code that level gives scans from farther off than a denser one.
 */
export const qrRunsOf = (value: string): QrRuns => {
  const { size, data } = encode(value, { ecc: 'M', border: QUIET_ZONE })
  return { size, runs: data.flatMap((row, y) => runsInRow({ row, y })) }
}

/**
 * A QR code as one SVG path over a square of `size` units, a unit a module, its quiet margin
 * included: a renderer lays the light square, then the path, over a `0 0 size size` view box.
 */
export type QrDrawing = { size: number; path: string }

// The same code as `qrRunsOf`'s, as one path.
export const qrDrawingOf = (value: string): QrDrawing => {
  const { size, runs } = qrRunsOf(value)
  const path = runs.map(({ x, y, length }) => `M${x} ${y}h${length}v1h-${length}z`).join('')
  return { size, path }
}
