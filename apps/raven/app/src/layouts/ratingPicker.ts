import { USER_RATING_RANGE, USER_RATING_STEP } from '@raven/core'

import { ITEM_RATING_COPY } from '@/layouts/copy'
import type { PickerProps } from '@/layouts/gridKit'
import type { ItemRating } from '@/layouts/itemKit'
import { APP_ICONS } from '@/theme/icons'

// The key of the option that takes a rating back.
const NO_RATING = 'none'

const STEPS = Array.from(
  { length: (USER_RATING_RANGE.max - USER_RATING_RANGE.min) / USER_RATING_STEP + 1 },
  (_, index) => USER_RATING_RANGE.max - index * USER_RATING_STEP,
)

// The picker's key for a rating: its number, or the one for none.
const ratingKeyOf = (rating: number | null): string =>
  rating === null ? NO_RATING : String(rating)

// The rating a picked key stands for; null for the one that takes it back.
const ratingOfKey = (key: string): number | null => (key === NO_RATING ? null : Number(key))

/**
 * What the rating picker offers: no rating, then 100 down to 0 in fives, and the title's own
 * mark among them where it is none of those, as one given on the web may be.
 */
const ratingOptionsOf = (rating: number | null): PickerProps<string>['options'] => {
  const marks = rating === null || STEPS.includes(rating) ? STEPS : [...STEPS, rating]
  return [
    { key: NO_RATING, label: ITEM_RATING_COPY.none },
    ...marks
      .toSorted((a, b) => b - a)
      .map((mark) => ({ key: ratingKeyOf(mark), label: ITEM_RATING_COPY.mark(mark) })),
  ]
}

// The rating as a picker: "Your rating", its mark or none, and the pick that changes it.
export const ratingPickerOf = ({ value, onChoose }: ItemRating): PickerProps<string> => ({
  label: ITEM_RATING_COPY.label,
  icon: APP_ICONS.gauge,
  options: ratingOptionsOf(value),
  value: ratingKeyOf(value),
  onChoose: (key) => onChoose(ratingOfKey(key)),
})

// How many ticks a held key moves the rating by one before it moves faster.
const HOLD_SLOW_TICKS = 10

// How far one tick of a held key moves a TV's rating: by one at first, then by the picker's step.
export const ratingHoldStepOf = (ticks: number): number =>
  ticks < HOLD_SLOW_TICKS ? 1 : USER_RATING_STEP
