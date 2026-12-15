import { describe, expect, it } from 'bun:test'

import { USER_RATING_STEP } from '@raven/core'

import { ratingHoldStepOf } from '@/layouts/ratingPicker'

describe('ratingHoldStepOf', () => {
  it('moves a held rating by one at first, then by the picker step', () => {
    expect(ratingHoldStepOf(1)).toBe(1)
    expect(ratingHoldStepOf(9)).toBe(1)
    expect(ratingHoldStepOf(10)).toBe(USER_RATING_STEP)
    expect(ratingHoldStepOf(40)).toBe(USER_RATING_STEP)
  })
})
