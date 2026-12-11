import { describe, expect, it } from 'bun:test'
import { USER_RATING_STEP, nearestUserRating, steppedUserRating } from '@/userRating'

describe('nearestUserRating', () => {
  it('rounds to a whole number and stays inside 0 to 100', () => {
    expect(nearestUserRating(72.6)).toBe(73)
    expect(nearestUserRating(140)).toBe(100)
    expect(nearestUserRating(-3)).toBe(0)
  })
})

describe('steppedUserRating', () => {
  it('moves a rating one step and keeps it inside 0 to 100', () => {
    expect(steppedUserRating({ rating: 70, by: USER_RATING_STEP })).toBe(75)
    expect(steppedUserRating({ rating: 98, by: USER_RATING_STEP })).toBe(100)
    expect(steppedUserRating({ rating: 2, by: -USER_RATING_STEP })).toBe(0)
  })

  it('starts a title with no rating from the middle', () => {
    expect(steppedUserRating({ rating: null, by: USER_RATING_STEP })).toBe(55)
    expect(steppedUserRating({ rating: null, by: -USER_RATING_STEP })).toBe(45)
  })
})
