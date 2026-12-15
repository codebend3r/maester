import { describe, expect, it } from 'bun:test'
import { VIDEO_EVENTS, initialVideoState, videoReducer } from '@/playback/videoState'

const playing = videoReducer(initialVideoState(20), { type: VIDEO_EVENTS.played })

describe('videoReducer', () => {
  it('starts paused and short of frames at the spot given', () => {
    expect(initialVideoState(20)).toEqual({
      time: 20,
      elementDuration: null,
      buffered: [],
      ended: false,
      paused: true,
      waiting: true,
      rate: 1,
    })
  })

  it('follows the clock, what is loaded, the length and the rate', () => {
    const moved = videoReducer(playing, { type: VIDEO_EVENTS.moved, time: 30, buffered: [[0, 40]] })
    expect(moved.time).toBe(30)
    expect(moved.buffered).toEqual([[0, 40]])
    expect(videoReducer(moved, { type: VIDEO_EVENTS.buffered, buffered: [] }).buffered).toEqual([])
    expect(videoReducer(moved, { type: VIDEO_EVENTS.duration, duration: 90 }).elementDuration).toBe(
      90,
    )
    expect(videoReducer(moved, { type: VIDEO_EVENTS.rate, rate: 2 }).rate).toBe(2)
  })

  it('leaves the end on a seek or a play', () => {
    const ended = videoReducer(playing, { type: VIDEO_EVENTS.ended })
    expect(ended.ended).toBe(true)
    expect(videoReducer(ended, { type: VIDEO_EVENTS.sought, time: 5 })).toMatchObject({
      time: 5,
      ended: false,
    })
    expect(videoReducer(ended, { type: VIDEO_EVENTS.played }).ended).toBe(false)
  })

  it('waits for frames only while it plays', () => {
    const flowing = videoReducer(playing, { type: VIDEO_EVENTS.flowing })
    expect(flowing.waiting).toBe(false)
    expect(videoReducer(flowing, { type: VIDEO_EVENTS.waiting }).waiting).toBe(true)
    const paused = videoReducer(flowing, { type: VIDEO_EVENTS.paused })
    expect(paused).toMatchObject({ paused: true, waiting: false })
    expect(videoReducer(paused, { type: VIDEO_EVENTS.waiting })).toBe(paused)
  })
})
