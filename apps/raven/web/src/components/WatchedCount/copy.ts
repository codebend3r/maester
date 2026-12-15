import { ITEM_TYPES, plural } from '@raven/core'

// What a count of unwatched things counts: a show's or season's episodes, or a saga's movies.
export type CountedUnit = typeof ITEM_TYPES.episode | typeof ITEM_TYPES.movie

type UnitWords = { one: string; many: string }

const UNIT_WORDS = {
  [ITEM_TYPES.episode]: { one: 'unwatched episode', many: 'unwatched episodes' },
  [ITEM_TYPES.movie]: { one: 'unwatched movie', many: 'unwatched movies' },
} as const satisfies Record<CountedUnit, UnitWords>

type UnwatchedProps = { n: number; unit: CountedUnit }

export const WATCHED_COUNT_COPY = {
  unwatched: ({ n, unit }: UnwatchedProps) => plural({ n, ...UNIT_WORDS[unit] }),
} as const
