import { describe, expect, it } from 'bun:test'
import { playedShareOf, withinLength } from '@/playedLine'

describe('withinLength', () => {
  it('keeps a spot between the start and the end', () => {
    expect([-5, 40, 130].map((value) => withinLength({ value, length: 100 }))).toEqual([0, 40, 100])
  })

  it('has no end to keep to while the length is not known', () => {
    expect(withinLength({ value: 9_000, length: Infinity })).toBe(9_000)
  })
})

describe('playedShareOf', () => {
  it('says how far along the line a spot is, never past either end', () => {
    expect(playedShareOf({ at: 30, duration: 120 })).toBe('25%')
    expect(playedShareOf({ at: 200, duration: 120 })).toBe('100%')
  })

  it('stands at the start while the length is not known', () => {
    expect(playedShareOf({ at: 30, duration: 0 })).toBe('0%')
  })
})
