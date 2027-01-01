import { describe, expect, it } from 'bun:test'

import {
  ADJUST_NAMES,
  adjustWayOf,
  chosenOptionOf,
  shareOf,
  steppedValue,
  valueAt,
} from '@/layouts/settingsValue'

const RANGE = { min: 5, max: 60 } as const

describe('valueAt', () => {
  it('reads the whole number under a finger, held at both ends', () => {
    expect(valueAt({ x: 0, width: 110, range: RANGE })).toBe(5)
    expect(valueAt({ x: 21, width: 110, range: RANGE })).toBe(16)
    expect(valueAt({ x: 400, width: 110, range: RANGE })).toBe(60)
    expect(valueAt({ x: -30, width: 110, range: RANGE })).toBe(5)
  })

  it('stays at the least before the track is laid out', () => {
    expect(valueAt({ x: 40, width: 0, range: RANGE })).toBe(5)
  })
})

describe('shareOf', () => {
  it('says how far along the track a value stands', () => {
    expect(shareOf({ value: 5, range: RANGE })).toBe(0)
    expect(shareOf({ value: 60, range: RANGE })).toBe(1)
    expect(shareOf({ value: 3, range: { min: 3, max: 3 } })).toBe(0)
  })
})

describe('steppedValue', () => {
  it('moves by the step and stops at the ends', () => {
    expect(steppedValue({ value: 15, way: 1, step: 5, range: RANGE })).toBe(20)
    expect(steppedValue({ value: 15, way: -1, step: 5, range: RANGE })).toBe(10)
    expect(steppedValue({ value: 60, way: 1, step: 5, range: RANGE })).toBe(60)
    expect(steppedValue({ value: 5, way: -1, step: 5, range: RANGE })).toBe(5)
  })

  it('steps a value set between two stops onto the one beside it', () => {
    expect(steppedValue({ value: 17, way: 1, step: 5, range: RANGE })).toBe(20)
    expect(steppedValue({ value: 17, way: -1, step: 5, range: RANGE })).toBe(15)
  })
})

describe('adjustWayOf', () => {
  it('knows the two ways a screen reader adjusts', () => {
    expect(adjustWayOf(ADJUST_NAMES.increment)).toBe(1)
    expect(adjustWayOf(ADJUST_NAMES.decrement)).toBe(-1)
    expect(adjustWayOf('activate')).toBeNull()
  })
})

describe('chosenOptionOf', () => {
  it('finds the option kept, or none', () => {
    const options = [{ key: 'a', label: 'A', hint: null }]
    expect(chosenOptionOf({ options, value: 'a' })).toEqual(options[0] ?? null)
    expect(chosenOptionOf<string>({ options, value: 'b' })).toBeNull()
  })
})
