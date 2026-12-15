import { describe, expect, it } from 'bun:test'

import { HOLD_MOVES, NUDGES, holdDelayOf, holdMoveOf, sheetStartOf } from '@/item/ratingSheet'
import { REMOTE_EVENTS } from '@/player/remote'

const KEY = { down: 0, up: 1 } as const

describe('sheetStartOf', () => {
  it('opens on the rating, or the middle of the scale with none yet', () => {
    expect(sheetStartOf(90)).toBe(90)
    expect(sheetStartOf(0)).toBe(0)
    expect(sheetStartOf(null)).toBe(50)
  })
})

describe('holdMoveOf', () => {
  it('starts a hold as Left or Right goes down', () => {
    expect(
      holdMoveOf({ eventType: REMOTE_EVENTS.right, eventKeyAction: KEY.down, held: null }),
    ).toEqual({ move: HOLD_MOVES.start, nudge: NUDGES.higher })
    expect(
      holdMoveOf({ eventType: REMOTE_EVENTS.left, eventKeyAction: KEY.down, held: null }),
    ).toEqual({ move: HOLD_MOVES.start, nudge: NUDGES.lower })
  })

  it('ignores the repeats of the key already held, and turns round for the other key', () => {
    expect(
      holdMoveOf({ eventType: REMOTE_EVENTS.right, eventKeyAction: KEY.down, held: NUDGES.higher }),
    ).toEqual({ move: HOLD_MOVES.none })
    expect(
      holdMoveOf({ eventType: REMOTE_EVENTS.left, eventKeyAction: KEY.down, held: NUDGES.higher }),
    ).toEqual({ move: HOLD_MOVES.start, nudge: NUDGES.lower })
  })

  it('ends the hold on the release', () => {
    expect(
      holdMoveOf({ eventType: REMOTE_EVENTS.right, eventKeyAction: KEY.up, held: NUDGES.higher }),
    ).toEqual({ move: HOLD_MOVES.stop })
  })

  it('moves once for a release that no key going down came before', () => {
    expect(
      holdMoveOf({ eventType: REMOTE_EVENTS.left, eventKeyAction: KEY.up, held: null }),
    ).toEqual({ move: HOLD_MOVES.tap, nudge: NUDGES.lower })
    expect(
      holdMoveOf({ eventType: REMOTE_EVENTS.right, eventKeyAction: undefined, held: null }),
    ).toEqual({ move: HOLD_MOVES.tap, nudge: NUDGES.higher })
  })

  it('leaves every other button alone', () => {
    expect(
      holdMoveOf({ eventType: REMOTE_EVENTS.select, eventKeyAction: KEY.down, held: null }),
    ).toEqual({ move: HOLD_MOVES.none })
  })
})

describe('holdDelayOf', () => {
  it('waits before the first repeat, then moves faster the longer the key is held', () => {
    expect(holdDelayOf(0)).toBeGreaterThan(holdDelayOf(1))
    expect(holdDelayOf(1)).toBe(holdDelayOf(7))
    expect(holdDelayOf(7)).toBeGreaterThan(holdDelayOf(8))
    expect(holdDelayOf(8)).toBe(holdDelayOf(80))
  })
})
