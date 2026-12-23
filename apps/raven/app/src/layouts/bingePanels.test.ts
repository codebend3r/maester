import { describe, expect, it } from 'bun:test'

import { panelWidthsOf } from '@/layouts/bingePanels'

describe('panelWidthsOf', () => {
  it('gives one show the whole width', () => {
    expect(panelWidthsOf({ width: 1815, count: 1, gap: 4 }).open).toBe(1815)
  })

  it.each([2, 3, 4])('fills the width with %i shows, the open one the widest', (count) => {
    const { open, closed } = panelWidthsOf({ width: 1815, count, gap: 4 })
    expect(open + closed * (count - 1) + 4 * (count - 1)).toBe(1815)
    expect(open).toBeGreaterThan(closed * 3)
  })
})
