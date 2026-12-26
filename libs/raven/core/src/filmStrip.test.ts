import { describe, expect, it } from 'bun:test'
import type { VideoFrames } from '@/contract'
import { STRIP_REACH, filmStripOf, stripLeftOf, stripOpacityOf } from '@/filmStrip'

const FRAMES: VideoFrames = { version: '1', interval: 30, count: 240, step: 1, isDone: true }

type ShownProps = { frames?: Partial<VideoFrames>; at: number }

const shown = ({ frames, at }: ShownProps) =>
  filmStripOf({ frames: { ...FRAMES, ...frames }, at })
    .filter(({ isShown }) => isShown)
    .map(({ index }) => index)

describe('filmStripOf', () => {
  it('puts the nearest frame in the middle, with its neighbours either side', () => {
    expect(shown({ at: 3_000 })).toEqual([98, 99, 100, 101, 102])
    expect(shown({ at: 3_016 })).toEqual([99, 100, 101, 102, 103])
    const middle = filmStripOf({ frames: FRAMES, at: 3_000 }).find(({ place }) => place === 0)
    expect(middle).toEqual({ index: 100, place: 0, isShown: true })
  })

  it('draws the frames about to come in, unseen', () => {
    const places = filmStripOf({ frames: FRAMES, at: 3_000 })
    expect(places.length).toBeGreaterThan(STRIP_REACH * 2 + 1)
    expect(places.filter(({ isShown }) => !isShown).map(({ index }) => index)).toEqual([
      96, 97, 103, 104,
    ])
  })

  it('stops at the start and the end of the video', () => {
    expect(shown({ at: 0 })).toEqual([0, 1, 2])
    expect(shown({ at: 99_999 })).toEqual([237, 238, 239])
  })

  it('shows only the frames made so far', () => {
    expect(shown({ frames: { step: 8 }, at: 3_000 })).toEqual([88, 96, 104, 112, 120])
    expect(shown({ frames: { step: 8 }, at: 99_999 })).toEqual([216, 224, 232])
  })

  it('is empty while there are none', () => {
    expect(shown({ frames: { step: null }, at: 60 })).toEqual([])
    expect(shown({ frames: { count: 0 }, at: 0 })).toEqual([])
  })
})

describe('stripLeftOf', () => {
  it('sets the frames side by side out from the middle, the same either way', () => {
    const lefts = [-2, -1, 0, 1, 2].map((place) =>
      stripLeftOf({ place, middle: 600, side: 300, gap: 20 }),
    )
    expect(lefts).toEqual([-940, -620, -300, 320, 640])
  })
})

describe('stripOpacityOf', () => {
  it('shows the middle whole, its neighbours paler and the ones read ahead not at all', () => {
    expect(stripOpacityOf({ place: 0, isShown: true })).toBe(1)
    expect(stripOpacityOf({ place: 2, isShown: true })).toBeLessThan(1)
    expect(stripOpacityOf({ place: 3, isShown: false })).toBe(0)
  })
})
