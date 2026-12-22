import { describe, expect, it } from 'bun:test'
import { PLAY_REPEATS, isPlayRepeat, nextPlayRepeat } from '@/playRepeat'

describe('nextPlayRepeat', () => {
  it('steps off, once, always and back to off', () => {
    expect(nextPlayRepeat(PLAY_REPEATS.off)).toBe(PLAY_REPEATS.once)
    expect(nextPlayRepeat(PLAY_REPEATS.once)).toBe(PLAY_REPEATS.always)
    expect(nextPlayRepeat(PLAY_REPEATS.always)).toBe(PLAY_REPEATS.off)
  })
})

describe('isPlayRepeat', () => {
  it("knows its own settings and not a music queue's", () => {
    expect(Object.values(PLAY_REPEATS).every(isPlayRepeat)).toBe(true)
    expect(isPlayRepeat('one')).toBe(false)
    expect(isPlayRepeat(null)).toBe(false)
  })
})
