import { describe, expect, it } from 'bun:test'
import { type Hold, HOLD_TICK_MS, holdRateOf, holdSpanOf, runHold, startHold } from '@/heldSeek'

const DOWN_AT = 1_000
const FILM_S = 7_200

type HeldForProps = { ms: number; direction?: Hold['direction']; at?: number; duration?: number }

// A hold ticked as a player ticks it until it has lasted `ms`.
const heldFor = ({ ms, direction = 1, at = 100, duration = FILM_S }: HeldForProps) =>
  Array.from({ length: ms / HOLD_TICK_MS }, (_, index) => (index + 1) * HOLD_TICK_MS).reduce(
    (hold, heldMs) => runHold({ hold, now: DOWN_AT + heldMs, duration }),
    startHold({ direction, at, now: DOWN_AT }),
  )

describe('holdSpanOf', () => {
  it('says how far a hold has gone, either way', () => {
    expect(holdSpanOf({ from: 100, at: 300.4 })).toBe('+3:20')
    expect(holdSpanOf({ from: 100, at: 55 })).toBe('-0:45')
    expect(holdSpanOf({ from: 100, at: 100 })).toBe('+0:00')
  })
})

describe('holdRateOf', () => {
  it('climbs from 2× to 6×, a step every second and a half, and stays there', () => {
    expect([0, 1_499, 1_500, 3_000, 4_500, 6_000, 60_000].map(holdRateOf)).toEqual([
      2, 2, 3, 4, 5, 6, 6,
    ])
  })
})

describe('runHold', () => {
  it('starts where the video is, at 2×', () => {
    expect(heldFor({ ms: 0 })).toMatchObject({ direction: 1, rate: 2, from: 100, at: 100 })
  })

  it('carries the playhead further each second the longer the key is held', () => {
    const reached = [1_000, 2_000, 6_000, 7_000].map((ms) => heldFor({ ms }).at)
    const [first = 0, second = 0, sixth = 0, seventh = 0] = reached
    // 1× of a two hour film is thirty seconds of it a second, so 2× is a minute.
    expect(first - 100).toBeCloseTo(60)
    expect(second - first).toBeGreaterThan(60)
    expect(seventh - sixth).toBeCloseTo(180)
    expect(heldFor({ ms: 7_000 })).toMatchObject({ rate: 6, from: 100 })
  })

  it('moves a short video, or one of unknown length, by ten seconds a second at 1×', () => {
    expect(heldFor({ ms: 1_000, duration: 600 }).at).toBeCloseTo(120)
    const hold = startHold({ direction: 1, at: 0, now: DOWN_AT })
    expect(runHold({ hold, now: DOWN_AT + 1_000, duration: null }).at).toBeCloseTo(20)
  })

  it('stops at the start and at the end', () => {
    expect(heldFor({ ms: 1_000, direction: -1, at: 4 }).at).toBe(0)
    expect(heldFor({ ms: 1_000, at: 595, duration: 600 }).at).toBe(600)
  })
})
