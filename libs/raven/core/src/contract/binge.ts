import { type Infer, isBoolean, isNumber, listOf, object } from '@/schema'

// How many shows an account can binge at once.
export const BINGE_LIMIT = 4

/**
 * `GET /api/binge`: the show ids an account is binging, most recently added
 * first, the ones it binged to the last episode, most recently finished
 * first, and whether it has seen the tip.
 */
export const isBingeState = object({
  ids: listOf(isNumber),
  historyIds: listOf(isNumber),
  hasSeenTip: isBoolean,
})

export type BingeState = Infer<typeof isBingeState>

// The keys of `BingeState` that hold a list of show ids.
type BingeListKey = {
  [Key in keyof BingeState]: BingeState[Key] extends number[] ? Key : never
}[keyof BingeState]

// Which of an account's two lists, by its key in `BingeState`: the shows it is binging, or the ones it binged to the end.
export const BINGE_LISTS = { current: 'ids', history: 'historyIds' } as const satisfies Record<
  string,
  BingeListKey
>

export type BingeList = (typeof BINGE_LISTS)[keyof typeof BINGE_LISTS]

// `PUT /api/binge/:id`.
export const isBingeChange = object({
  binge: isBoolean,
})

export type BingeChange = Infer<typeof isBingeChange>
