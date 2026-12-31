import { describe, expect, it } from 'bun:test'

import { PICTURE_RATIOS, backdropFitOf, coverWidthOf } from '@/layouts/backdropFit'

describe('backdropFitOf', () => {
  it('covers a box wider than the picture, cutting a quarter of the rest from the top', () => {
    expect(backdropFitOf({ width: 1600, height: 500 })).toEqual({
      width: 1600,
      height: 900,
      left: 0,
      top: -100,
    })
  })

  it('covers a box taller than the picture, centred side to side', () => {
    expect(backdropFitOf({ width: 800, height: 900 })).toEqual({
      width: 1600,
      height: 900,
      left: -400,
      top: 0,
    })
  })

  it('keeps one size while the box narrows', () => {
    const open = backdropFitOf({ width: 1600, height: 500, widest: 1600 })
    const closed = backdropFitOf({ width: 400, height: 500, widest: 1600 })
    expect(closed).toEqual({ ...open, left: -600 })
  })
})

describe('coverWidthOf', () => {
  it('is the box a picture covers, or wider where the box is taller than the picture', () => {
    expect(coverWidthOf({ width: 1920, height: 700, ratio: PICTURE_RATIOS.backdrop })).toBe(1920)
    expect(coverWidthOf({ width: 400, height: 900, ratio: PICTURE_RATIOS.backdrop })).toBe(1600)
    expect(coverWidthOf({ width: 200, height: 600, ratio: PICTURE_RATIOS.poster })).toBe(400)
  })
})
