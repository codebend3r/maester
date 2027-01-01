import { describe, expect, it } from 'bun:test'

import { squareCropOf } from '@/platform/squareCrop'

describe('squareCropOf', () => {
  it('keeps the middle of a picture wider or taller than a square', () => {
    expect(squareCropOf({ width: 401, height: 200 })).toEqual({
      originX: 100,
      originY: 0,
      width: 200,
      height: 200,
    })
    expect(squareCropOf({ width: 300, height: 500 })).toEqual({
      originX: 0,
      originY: 100,
      width: 300,
      height: 300,
    })
  })
})
