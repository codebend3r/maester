import { USER_RATING_RANGE } from '@/contract/items'

// How far one press moves a rating on a device with no slider, and how far apart the marks its picker offers stand.
export const USER_RATING_STEP = 5

// Where a title with no rating starts from: the middle of the scale.
export const USER_RATING_START = (USER_RATING_RANGE.min + USER_RATING_RANGE.max) / 2

// The whole number inside the scale nearest to `value`.
export const nearestUserRating = (value: number): number =>
  Math.min(USER_RATING_RANGE.max, Math.max(USER_RATING_RANGE.min, Math.round(value)))

type SteppedUserRatingProps = { rating: number | null; by: number }

// The rating `by` away, kept inside the scale; a title with none starts from the middle.
export const steppedUserRating = ({ rating, by }: SteppedUserRatingProps): number =>
  nearestUserRating((rating ?? USER_RATING_START) + by)
