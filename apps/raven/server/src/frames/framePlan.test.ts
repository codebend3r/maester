import { describe, expect, it } from 'vitest'
import { FRAME_STEPS, framePlanOf, passOf } from '@/frames/framePlan'

describe('framePlanOf', () => {
  it('spreads 240 frames over a film', () => {
    expect(framePlanOf(7_200)).toEqual({ interval: 30, count: 240 })
  })

  it('takes one every five seconds of a short video', () => {
    expect(framePlanOf(62)).toEqual({ interval: 5, count: 13 })
  })

  it('takes none of a video whose length is not known', () => {
    expect(framePlanOf(null).count).toBe(0)
    expect(framePlanOf(0).count).toBe(0)
  })
})

describe('passOf', () => {
  it('spreads the first pass over the whole video, then fills in between', () => {
    expect(passOf({ count: 20, step: 8 })).toEqual([0, 8, 16])
    expect(passOf({ count: 20, step: 4 })).toEqual([4, 12])
    expect(passOf({ count: 20, step: 2 })).toEqual([2, 6, 10, 14, 18])
  })

  it('makes every frame once in all', () => {
    const made = FRAME_STEPS.flatMap((step) => passOf({ count: 239, step }))
    expect(made.toSorted((a, b) => a - b)).toEqual(Array.from({ length: 239 }, (_, at) => at))
  })
})
