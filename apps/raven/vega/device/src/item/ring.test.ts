import { describe, expect, it } from 'bun:test'

import { ringSweepOf } from '@/item/ring'

describe('ringSweepOf', () => {
  it('fills the right half first, then the left', () => {
    expect(ringSweepOf(0)).toEqual({ right: 0, left: 0 })
    expect(ringSweepOf(0.25)).toEqual({ right: 90, left: 0 })
    expect(ringSweepOf(0.5)).toEqual({ right: 180, left: 0 })
    expect(ringSweepOf(0.9)).toEqual({ right: 180, left: 144 })
    expect(ringSweepOf(1)).toEqual({ right: 180, left: 180 })
  })

  it('holds a fraction past either end to the ring', () => {
    expect(ringSweepOf(-1)).toEqual({ right: 0, left: 0 })
    expect(ringSweepOf(2)).toEqual({ right: 180, left: 180 })
  })
})
