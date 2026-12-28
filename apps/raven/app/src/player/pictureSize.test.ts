import { describe, expect, it } from 'bun:test'

import { isSizeKnown } from '@/player/pictureSize'

describe('isSizeKnown', () => {
  it('takes a size only with both its sides', () => {
    expect(isSizeKnown({ width: 1080, height: 1920 })).toBe(true)
    expect(isSizeKnown({ width: 0, height: 0 })).toBe(false)
    expect(isSizeKnown({ width: null, height: 1920 })).toBe(false)
  })
})
