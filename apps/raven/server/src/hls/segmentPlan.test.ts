import { describe, expect, it } from 'vitest'
import {
  PLAN_OPENING,
  planStartOf,
  remuxPlan,
  runSegmentTimes,
  segmentDurations,
  transcodePlan,
} from '@/hls/segmentPlan'

const SPIKE_PLAN = {
  boundaries: [0, 15.5, 22.125, 31.458, 41.458, 51.458, 59.542, 69.542, 80.042],
  duration: 89.959,
}

describe('remuxPlan', () => {
  it('starts each segment at the first keyframe six seconds past the last start', () => {
    const plan = remuxPlan({ keyframes: [0, 0.5, 9.5, 10, 13, 16.2, 30], duration: 31 })

    expect(plan).toEqual({ boundaries: [0, 9.5, 16.2, 30], duration: 31 })
    expect(plan && segmentDurations(plan)).toEqual([9.5, 6.7, 13.8, 1])
  })

  it('starts segment 0 at the first keyframe', () => {
    const plan = remuxPlan({ keyframes: [0.041, 6.5, 12.9], duration: 15 })

    expect(plan).toMatchObject({ boundaries: [0.041, 6.5, 12.9] })
    expect(plan && segmentDurations(plan)).toEqual([6.459, 6.4, 2.1])
  })

  it('takes a keyframe exactly six seconds on', () => {
    const plan = remuxPlan({ keyframes: [0, 3, 6, 12], duration: 14 })

    expect(plan).toMatchObject({ boundaries: [0, 6, 12] })
  })

  it('keeps millisecond sums exact', () => {
    const plan = remuxPlan({ keyframes: [0, 6.001, 12.002, 18.003], duration: 20.004 })

    expect(plan && segmentDurations(plan)).toEqual([6.001, 6.001, 6.001, 2.001])
  })

  it('answers null when two boundaries lie more than twenty seconds apart', () => {
    expect(remuxPlan({ keyframes: [0, 5, 26], duration: 30 })).toBeNull()
  })

  it('answers null when the last boundary lies more than twenty seconds from the end', () => {
    expect(remuxPlan({ keyframes: [0, 6, 12], duration: 40 })).toBeNull()
  })

  it('accepts a gap of exactly twenty seconds', () => {
    expect(remuxPlan({ keyframes: [0, 20], duration: 40 })).toMatchObject({ boundaries: [0, 20] })
  })

  it('answers null with no keyframes', () => {
    expect(remuxPlan({ keyframes: [], duration: 10 })).toBeNull()
  })

  it('ignores keyframes at or past the duration', () => {
    const plan = remuxPlan({ keyframes: [0, 7, 10, 11], duration: 10 })

    expect(plan).toEqual({ boundaries: [0, 7], duration: 10 })
  })
})

describe('transcodePlan', () => {
  it('cuts every six seconds and ends at the duration', () => {
    const plan = transcodePlan({ start: 0, duration: 13, frameRate: 24 })

    expect(plan).toEqual({ boundaries: [0, 6, 12], duration: 13 })
    expect(segmentDurations(plan)).toEqual([6, 6, 1])
  })

  it('has no short segment when the duration divides evenly', () => {
    const plan = transcodePlan({ start: 0, duration: 12, frameRate: null })

    expect(plan.boundaries).toEqual([0, 6])
    expect(segmentDurations(plan)).toEqual([6, 6])
  })

  it("starts at the file's own clock, where a recording's does not begin at zero", () => {
    const plan = transcodePlan({ start: 2.5, duration: 16, frameRate: 25 })

    expect(plan).toEqual({ boundaries: [2.5, 8.5, 14.5], duration: 16 })
    expect(segmentDurations(plan)).toEqual([6, 6, 1.5])
  })

  it('puts each boundary on a frame of the video, from its first', () => {
    const plan = transcodePlan({ start: 0.08, duration: 66, frameRate: 24000 / 1001 })

    // 144 frames of 1001/24000 s, then 288, then 432: no boundary between two frames.
    expect(plan.boundaries.slice(0, 4)).toEqual([0.08, 6.086, 12.092, 18.098])
    expect(plan.boundaries[10]).toBe(60.098)
  })

  it('keeps one segment for a duration of nothing', () => {
    expect(transcodePlan({ start: 0, duration: 0, frameRate: 25 }).boundaries).toEqual([0])
  })
})

describe('segmentDurations', () => {
  it('measures the spike plan to the millisecond', () => {
    expect(segmentDurations(SPIKE_PLAN)).toEqual([
      15.5, 6.625, 9.333, 10, 10, 8.084, 10, 10.5, 9.917,
    ])
  })
})

describe('runSegmentTimes', () => {
  it('lists the boundaries after the run start, relative to it', () => {
    expect(runSegmentTimes({ plan: SPIKE_PLAN, from: 4 })).toEqual([10, 18.084, 28.084, 38.584])
  })

  it('lists every boundary after the first for a run from zero', () => {
    expect(runSegmentTimes({ plan: SPIKE_PLAN, from: 0 })).toEqual([
      15.5, 22.125, 31.458, 41.458, 51.458, 59.542, 69.542, 80.042,
    ])
  })

  it('lists nothing from the last segment', () => {
    expect(runSegmentTimes({ plan: SPIKE_PLAN, from: 8 })).toEqual([])
  })

  it('lists nothing past the last segment', () => {
    expect(runSegmentTimes({ plan: SPIKE_PLAN, from: 20 })).toEqual([])
  })
})

describe('planStartOf', () => {
  it('opens at the segment whose span holds the spot, the spot itself the offset', () => {
    expect(planStartOf({ plan: SPIKE_PLAN, at: 35 })).toEqual({ offset: 35, segment: 3 })
    expect(planStartOf({ plan: SPIKE_PLAN, at: 15.5 })).toEqual({ offset: 15.5, segment: 1 })
  })

  it('counts the spot from the first segment of a plan that starts late', () => {
    const late = { boundaries: [2, 8, 14], duration: 20 }
    expect(planStartOf({ plan: late, at: 7 })).toEqual({ offset: 7, segment: 1 })
  })

  it('opens at the start for no spot, or one at or past the end', () => {
    expect(planStartOf({ plan: SPIKE_PLAN, at: 0 })).toEqual(PLAN_OPENING)
    expect(planStartOf({ plan: SPIKE_PLAN, at: 89.959 })).toEqual(PLAN_OPENING)
    expect(planStartOf({ plan: SPIKE_PLAN, at: 500 })).toEqual(PLAN_OPENING)
  })
})
