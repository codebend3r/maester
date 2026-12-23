import { describe, expect, it } from 'bun:test'

import { logoSizeOf } from '@/layouts/titleArtSize'

describe('logoSizeOf', () => {
  it('covers the same area whatever the shape', () => {
    const wide = logoSizeOf({ area: 10_000, ratio: 4, maxWidth: 1000 })
    const square = logoSizeOf({ area: 10_000, ratio: 1, maxWidth: 1000 })
    expect(wide).toEqual({ width: 200, height: 50 })
    expect(square).toEqual({ width: 100, height: 100 })
  })

  it('stays inside its room, keeping its shape', () => {
    expect(logoSizeOf({ area: 10_000, ratio: 4, maxWidth: 80 })).toEqual({ width: 80, height: 20 })
  })
})
