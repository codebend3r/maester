import { describe, expect, it } from 'bun:test'
import { encode } from 'uqr'

import { qrDrawingOf, qrRunsOf } from '@/lib/qrDrawing'

const LINK = 'https://raven.example/link?code=BCDF-GHJK'

describe('qrRunsOf', () => {
  it('covers every dark module of the code once, and no light one', () => {
    const { size, runs } = qrRunsOf(LINK)
    const { data } = encode(LINK, { ecc: 'M', border: 4 })
    const dark = data.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? [`${x} ${y}`] : [])))
    const covered = runs.flatMap(({ x, y, length }) =>
      Array.from({ length }, (_, step) => `${x + step} ${y}`),
    )
    expect(size).toBe(data.length)
    expect(covered).toEqual(dark)
  })

  it('draws a square inside its quiet margin, the finder pattern in its corner', () => {
    const { size, runs } = qrRunsOf(LINK)
    // Version 1 is 21 modules a side, every version adds four, and the margin is four each side.
    expect((size - 8 - 21) % 4).toBe(0)
    // The finder's top edge: seven dark modules from inside the margin, as one run.
    expect(runs[0]).toEqual({ x: 4, y: 4, length: 7 })
  })

  it('draws a longer value as a larger code', () => {
    expect(qrRunsOf('a'.repeat(200)).size).toBeGreaterThan(qrRunsOf('a').size)
  })
})

describe('qrDrawingOf', () => {
  it('draws each run as one box of the path', () => {
    const { size, runs } = qrRunsOf(LINK)
    const drawing = qrDrawingOf(LINK)
    expect(drawing.size).toBe(size)
    expect(drawing.path).toStartWith('M4 4h7v1h-7z')
    expect(drawing.path.split('z')).toHaveLength(runs.length + 1)
  })
})
