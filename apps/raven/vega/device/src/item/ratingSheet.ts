import { USER_RATING_START } from '@raven/core'

import { REMOTE_EVENTS } from '@/player/remote'

// Which way Left and Right move the rating.
export const NUDGES = { lower: -1, higher: 1 } as const

export type Nudge = (typeof NUDGES)[keyof typeof NUDGES]

// The remote's buttons the sheet's number answers, in Vega's `HWEvent` names.
const NUDGE_EVENTS = new Map<string, Nudge>([
  [REMOTE_EVENTS.left, NUDGES.lower],
  [REMOTE_EVENTS.right, NUDGES.higher],
])

// Vega's `eventKeyAction` for a key going down; anything else is its release.
const KEY_DOWN = 0

// What the sheet opens on: the viewer's rating, or the middle of the scale with none yet.
export const sheetStartOf = (rating: number | null): number => rating ?? USER_RATING_START

// What a press of the remote does to the number while it has the focus.
export const HOLD_MOVES = { start: 'start', stop: 'stop', tap: 'tap', none: 'none' } as const

export type HoldMove =
  | { move: typeof HOLD_MOVES.start; nudge: Nudge }
  | { move: typeof HOLD_MOVES.tap; nudge: Nudge }
  | { move: typeof HOLD_MOVES.stop }
  | { move: typeof HOLD_MOVES.none }

type HoldMoveOfProps = {
  eventType: string
  eventKeyAction: number | undefined
  // The way a key already held is moving the rating; null with none held.
  held: Nudge | null
}

/**
 * Left and Right as the sheet reads them. A key going down starts a hold, which moves the
 * rating at once and then keeps moving it; its repeats while held change nothing. A release
 * ends the hold, and a release with no hold before it, from a remote that reports no key going
 * down, moves the rating once.
 */
export const holdMoveOf = ({ eventType, eventKeyAction, held }: HoldMoveOfProps): HoldMove => {
  const nudge = NUDGE_EVENTS.get(eventType)
  if (nudge === undefined) return { move: HOLD_MOVES.none }
  if (eventKeyAction === KEY_DOWN) {
    return held === nudge ? { move: HOLD_MOVES.none } : { move: HOLD_MOVES.start, nudge }
  }
  return held === null ? { move: HOLD_MOVES.tap, nudge } : { move: HOLD_MOVES.stop }
}

// How a held key speeds up: a pause before it repeats, a steady pace, then a fast one.
const HOLD_PACE = { firstMs: 400, steadyMs: 120, fastMs: 40, fastAfter: 8 } as const

// How long a held key waits before it moves the rating again, by how many times it has repeated.
export const holdDelayOf = (repeats: number): number => {
  if (repeats <= 0) return HOLD_PACE.firstMs
  return repeats < HOLD_PACE.fastAfter ? HOLD_PACE.steadyMs : HOLD_PACE.fastMs
}
