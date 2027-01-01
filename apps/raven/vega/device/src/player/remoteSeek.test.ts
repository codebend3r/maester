import { afterEach, beforeEach, describe, expect, it, jest } from 'bun:test'

import { REMOTE_EVENTS } from '@/player/remote'
import { HOLD_AFTER_MS, SEEK_MARKS, type SeekShown, remoteSeekFor } from '@/player/remoteSeek'

// How long the foot lingers in these tests, as Settings might have it.
const LINGER_MS = 4_000

const KEY = { down: 0, up: 1 } as const

type FakeVideo = {
  currentTime: number
  duration: number
  paused: boolean
  play: () => Promise<void>
  pause: () => void
}

type PlayerProps = { at?: number; duration?: number; paused?: boolean }

// A player's remote over a video that only remembers what it was told.
const remoteOver = ({ at = 100, duration = 7_200, paused = false }: PlayerProps = {}) => {
  const video: FakeVideo = {
    currentTime: at,
    duration,
    paused,
    play: async () => {
      video.paused = false
    },
    pause: () => {
      video.paused = true
    },
  }
  const shown: (SeekShown | null)[] = []
  const remote = remoteSeekFor({
    videoOf: () => video,
    onShown: (next) => shown.push(next),
    lingerMsOf: () => LINGER_MS,
  })
  const press = (eventType: string) => {
    remote.respond({ eventType, eventKeyAction: KEY.down })
    remote.respond({ eventType, eventKeyAction: KEY.up })
  }
  return { video, remote, press, latest: () => shown.at(-1) ?? null }
}

describe('remoteSeekFor', () => {
  beforeEach(() => jest.useFakeTimers({ now: 1_000 }))
  afterEach(() => jest.useRealTimers())

  it('only skips on a skip button, however long it is held', () => {
    const { video, remote, latest } = remoteOver()
    remote.respond({ eventType: REMOTE_EVENTS.skipForward, eventKeyAction: KEY.down })
    jest.advanceTimersByTime(HOLD_AFTER_MS * 10)
    expect(video.paused).toBe(false)
    expect(latest()).toBeNull()
    remote.respond({ eventType: REMOTE_EVENTS.skipForward, eventKeyAction: KEY.up })
    expect(video.currentTime).toBe(110)
  })

  it('skips 10, 20 and then 30 seconds on quick presses, and shows each for as long as the controls linger', () => {
    const { video, press, latest } = remoteOver()
    const spots = [1, 2, 3].map(() => {
      press(REMOTE_EVENTS.right)
      return video.currentTime
    })
    expect(spots).toEqual([110, 130, 160])
    expect(latest()).toMatchObject({
      mark: { kind: SEEK_MARKS.skip, step: { seconds: 30 } },
      from: 130,
      at: 160,
    })
    jest.advanceTimersByTime(LINGER_MS - 1)
    expect(latest()).not.toBeNull()
    jest.advanceTimersByTime(1)
    expect(latest()).toBeNull()
    press(REMOTE_EVENTS.left)
    expect(video.currentTime).toBe(150)
    expect(video.paused).toBe(false)
  })

  it('never skips past the start or the end', () => {
    const start = remoteOver({ at: 4 })
    start.press(REMOTE_EVENTS.skipBackward)
    expect(start.video.currentTime).toBe(0)
    const end = remoteOver({ at: 595, duration: 600 })
    end.press(REMOTE_EVENTS.skipForward)
    expect(end.video.currentTime).toBe(600)
  })

  it('runs faster the longer Right is held over a still picture, then plays on from there', () => {
    const { video, remote, latest } = remoteOver()
    remote.respond({ eventType: REMOTE_EVENTS.right, eventKeyAction: KEY.down })
    jest.advanceTimersByTime(HOLD_AFTER_MS)
    expect(latest()).toMatchObject({ mark: { kind: SEEK_MARKS.hold, hold: { rate: 2 } }, at: 100 })
    expect(video.paused).toBe(true)
    // The key's repeats while it is held start nothing over.
    remote.respond({ eventType: REMOTE_EVENTS.right, eventKeyAction: KEY.down })
    jest.advanceTimersByTime(6_000)
    expect(latest()).toMatchObject({
      mark: { kind: SEEK_MARKS.hold, hold: { rate: 6 } },
      from: 100,
    })
    expect(video.currentTime).toBe(100)
    remote.respond({ eventType: REMOTE_EVENTS.right, eventKeyAction: KEY.up })
    expect(video.currentTime).toBeGreaterThan(600)
    expect(video.paused).toBe(false)
    const landed = video.currentTime
    expect(latest()).toMatchObject({ mark: { kind: SEEK_MARKS.still }, at: landed })
    jest.advanceTimersByTime(LINGER_MS)
    expect(video.currentTime).toBe(landed)
    expect(latest()).toBeNull()
  })

  it('stays paused on the new spot when it was paused before the hold', () => {
    const { video, remote } = remoteOver({ at: 1_000, paused: true })
    remote.respond({ eventType: REMOTE_EVENTS.left, eventKeyAction: KEY.down })
    jest.advanceTimersByTime(HOLD_AFTER_MS + 2_000)
    remote.respond({ eventType: REMOTE_EVENTS.left, eventKeyAction: KEY.up })
    expect(video.currentTime).toBeLessThan(900)
    expect(video.paused).toBe(true)
  })

  it('plays and pauses on Select and Play/Pause, but not while a key is held', () => {
    const { video, remote, press } = remoteOver()
    press(REMOTE_EVENTS.select)
    expect(video.paused).toBe(true)
    press(REMOTE_EVENTS.playPause)
    expect(video.paused).toBe(false)
    remote.respond({ eventType: REMOTE_EVENTS.right, eventKeyAction: KEY.down })
    jest.advanceTimersByTime(HOLD_AFTER_MS)
    press(REMOTE_EVENTS.playPause)
    expect(video.paused).toBe(true)
  })

  it('keeps the time up while paused, and lets it go once the video plays on', () => {
    const { press, latest } = remoteOver({ at: 250 })
    press(REMOTE_EVENTS.playPause)
    press(REMOTE_EVENTS.right)
    jest.advanceTimersByTime(LINGER_MS * 3)
    expect(latest()).toMatchObject({ mark: { kind: SEEK_MARKS.still }, at: 260 })
    press(REMOTE_EVENTS.playPause)
    expect(latest()).not.toBeNull()
    jest.advanceTimersByTime(LINGER_MS)
    expect(latest()).toBeNull()
  })

  it('leaves the video alone once stopped', () => {
    const { video, remote } = remoteOver()
    remote.respond({ eventType: REMOTE_EVENTS.right, eventKeyAction: KEY.down })
    remote.stop()
    jest.advanceTimersByTime(HOLD_AFTER_MS)
    expect(video.paused).toBe(false)
  })
})
