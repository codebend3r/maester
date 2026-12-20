import { describe, expect, it } from 'bun:test'

import { qrDrawingOf } from '@/lib/qrDrawing'

describe('qrDrawingOf', () => {
  it('draws a square of modules inside its quiet margin, the finder pattern in its corner', () => {
    const { size, path } = qrDrawingOf('https://raven.example/link?code=BCDF-GHJK')
    // Version 1 is 21 modules a side, every version adds four, and the margin is four each side.
    expect((size - 8 - 21) % 4).toBe(0)
    // The finder's top edge: seven dark modules from inside the margin, then a light one.
    expect(path.startsWith('M4 4h1v1h-1zM5 4h1v1h-1z')).toBe(true)
    expect(path).toContain('M10 4h1v1h-1z')
    expect(path).not.toContain('M11 4h1v1h-1z')
  })

  it('draws a longer value as a larger code', () => {
    expect(qrDrawingOf('a'.repeat(200)).size).toBeGreaterThan(qrDrawingOf('a').size)
  })
})
