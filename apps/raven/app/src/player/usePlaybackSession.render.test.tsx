import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  AT_HOME,
  PLAYBACK_MODES,
  type PlaybackMode,
  SESSION_EVENTS,
  SESSION_PHASES,
  type SessionState,
  type StreamQuality,
  modeOf,
  sourcedOf,
} from '@raven/core'
import type { MediaSources, SourceRequest } from '@raven/native/headless'
import { act, renderHook } from '@testing-library/react-native'

import type { IsServed } from '@/player/stallCheck'
import { LOAD_TIMEOUT_MS, STALL_REOPEN_MS, usePlaybackSession } from '@/player/usePlaybackSession'

const { direct, remux, transcode } = PLAYBACK_MODES

const PICKS = { high720: 'high720', sd480: 'sd480' } as const satisfies Partial<
  Record<StreamQuality, StreamQuality>
>

// Sources that answer at once, each naming the way it was asked for.
const SOURCES: MediaSources = {
  source: async (request: SourceRequest) => {
    requested.push(request)
    return { ok: true, source: { uri: `http://nas:8080/${request.mode}`, headers: {} } }
  },
  trackSource: async () => ({ ok: true, source: { uri: 'http://nas:8080/track', headers: {} } }),
  downloadSource: async () => ({ ok: true, source: { uri: 'http://nas:8080/copy', headers: {} } }),
  sidecars: async ({ mediaId, trackIds }) =>
    trackIds.map((trackId) => ({ trackId, uri: `http://nas:8080/${mediaId}/${trackId}` })),
  subtitleAccess: async () => null,
  networkFor: async () => AT_HOME,
  warm: async () => undefined,
  close: () => undefined,
}

// What each source was asked for, oldest first.
const requested: SourceRequest[] = []

// The file's one sidecar, which a player that draws the subtitles itself loads beside it.
const SIDECAR_IDS = ['external-0'] as const

const attemptOf = (state: SessionState): number =>
  state.phase === SESSION_PHASES.failed ? -1 : state.attempt

type RenderSessionProps = { isWaiting: boolean; clock?: number }

// A server that has let go of every stalled file, as a lapsed pass leaves it.
const LET_GO: IsServed = async () => false

type SessionOfProps = {
  modes: readonly PlaybackMode[]
  isServed?: IsServed
  preferred?: StreamQuality | null
}

const renderSession = ({ modes, isServed = LET_GO, preferred = null }: SessionOfProps) =>
  renderHook(
    ({ isWaiting, clock = 0 }: RenderSessionProps) =>
      usePlaybackSession({
        media: { id: 20 },
        modes,
        at: 0,
        audio: null,
        problems: [],
        preferred,
        sources: SOURCES,
        sidecars: SIDECAR_IDS,
        isWaiting,
        clock,
        isServed,
      }),
    { initialProps: { isWaiting: false } },
  )

// Lets the session's source requests answer.
const settle = async () => act(async () => undefined)

describe('usePlaybackSession', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    requested.length = 0
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('hands a file played as it is its sidecars with the source, and a stream none', async () => {
    const file = await renderSession({ modes: [direct] })
    await settle()
    expect(sourcedOf(file.result.current.state)?.sidecars).toEqual([
      { trackId: SIDECAR_IDS[0], uri: `http://nas:8080/20/${SIDECAR_IDS[0]}` },
    ])
    const stream = await renderSession({ modes: [remux] })
    await settle()
    expect(sourcedOf(stream.result.current.state)?.sidecars).toEqual([])
  })

  it("asks the plan's own size until the viewer picks one, which it then asks instead", async () => {
    const { result } = await renderSession({ modes: [transcode, direct], preferred: PICKS.high720 })
    await settle()
    expect(requested.at(-1)).toMatchObject({
      mode: transcode,
      quality: null,
      preferred: PICKS.high720,
    })
    await act(async () => {
      result.current.dispatch({
        type: SESSION_EVENTS.qualityPicked,
        quality: PICKS.sd480,
        burn: null,
        at: 30,
      })
    })
    await settle()
    expect(requested.at(-1)).toMatchObject({ mode: transcode, quality: PICKS.sd480 })
  })

  it('takes no late load for a way it timed out, and times the next way afresh', async () => {
    const { result } = await renderSession({ modes: [direct, remux, transcode] })
    await settle()
    expect(result.current.state.phase).toBe(SESSION_PHASES.loading)
    const timedOut = attemptOf(result.current.state)

    await act(async () => {
      jest.advanceTimersByTime(LOAD_TIMEOUT_MS)
    })
    await settle()
    expect(modeOf(result.current.state)).toBe(remux)
    expect(result.current.state.phase).toBe(SESSION_PHASES.loading)

    await act(async () => {
      result.current.dispatch({ type: SESSION_EVENTS.loaded, attempt: timedOut })
    })
    expect(modeOf(result.current.state)).toBe(remux)
    expect(result.current.state.phase).toBe(SESSION_PHASES.loading)

    await act(async () => {
      jest.advanceTimersByTime(LOAD_TIMEOUT_MS - 1)
    })
    expect(modeOf(result.current.state)).toBe(remux)
    await act(async () => {
      jest.advanceTimersByTime(1)
    })
    await settle()
    expect(modeOf(result.current.state)).toBe(transcode)
  })

  it('stops the clock once the way it timed loads', async () => {
    const { result } = await renderSession({ modes: [direct, remux] })
    await settle()
    await act(async () => {
      result.current.dispatch({
        type: SESSION_EVENTS.loaded,
        attempt: attemptOf(result.current.state),
      })
    })
    await act(async () => {
      jest.advanceTimersByTime(LOAD_TIMEOUT_MS * 2)
    })
    expect(result.current.state.phase).toBe(SESSION_PHASES.playing)
    expect(modeOf(result.current.state)).toBe(direct)
  })

  describe('a stall', () => {
    // The session playing its first way, its source loaded.
    const playing = async ({ modes, isServed }: SessionOfProps) => {
      const session = await renderSession({ modes, isServed })
      await settle()
      await act(async () => {
        session.result.current.dispatch({
          type: SESSION_EVENTS.loaded,
          attempt: attemptOf(session.result.current.state),
        })
      })
      return session
    }

    it('opens a direct play again from the spot once it has waited for data too long and the server let go of its file, as a lapsed ticket leaves AVPlayer', async () => {
      const asked: string[] = []
      const isServed: IsServed = async ({ source }) => {
        asked.push(source.uri)
        return false
      }
      const { result, rerender } = await playing({ modes: [direct, remux], isServed })
      await rerender({ isWaiting: true, clock: 312.5 })
      await act(async () => {
        jest.advanceTimersByTime(STALL_REOPEN_MS - 1)
      })
      expect(result.current.state.phase).toBe(SESSION_PHASES.playing)
      expect(asked).toEqual([])
      await act(async () => {
        jest.advanceTimersByTime(1)
      })
      await settle()
      expect(asked).toEqual(['http://nas:8080/direct'])
      expect(modeOf(result.current.state)).toBe(direct)
      expect(result.current.state).toMatchObject({ at: 312.5, attempt: 1 })
    })

    it('keeps a direct play and its buffer while the server still hands out its file, asking again each round', async () => {
      const asked: string[] = []
      const isServed: IsServed = async ({ source }) => {
        asked.push(source.uri)
        return true
      }
      const { result, rerender } = await playing({ modes: [direct, remux], isServed })
      await rerender({ isWaiting: true, clock: 40 })
      await act(async () => {
        jest.advanceTimersByTime(STALL_REOPEN_MS)
      })
      await settle()
      await act(async () => {
        jest.advanceTimersByTime(STALL_REOPEN_MS)
      })
      await settle()
      expect(asked).toHaveLength(2)
      expect(result.current.state).toMatchObject({ phase: SESSION_PHASES.playing, attempt: 0 })
    })

    it('opens it again when the check itself fails, as no answer from the server is its letting go', async () => {
      const isServed: IsServed = async () => {
        throw new Error('network down')
      }
      const { result, rerender } = await playing({ modes: [direct, remux], isServed })
      await rerender({ isWaiting: true, clock: 12 })
      await act(async () => {
        jest.advanceTimersByTime(STALL_REOPEN_MS)
      })
      await settle()
      expect(result.current.state).toMatchObject({ at: 12, attempt: 1 })
    })

    it('waits while the clock still moves, as a player still playing what it holds', async () => {
      const { result, rerender } = await playing({ modes: [direct, remux] })
      await rerender({ isWaiting: true, clock: 1 })
      await act(async () => {
        jest.advanceTimersByTime(STALL_REOPEN_MS - 1)
      })
      await rerender({ isWaiting: true, clock: 2 })
      await act(async () => {
        jest.advanceTimersByTime(STALL_REOPEN_MS - 1)
      })
      expect(result.current.state).toMatchObject({ phase: SESSION_PHASES.playing, attempt: 0 })
    })

    it('lets a stall end by itself when the data comes', async () => {
      const { result, rerender } = await playing({ modes: [direct, remux] })
      await rerender({ isWaiting: true })
      await act(async () => {
        jest.advanceTimersByTime(STALL_REOPEN_MS - 1)
      })
      await rerender({ isWaiting: false })
      await act(async () => {
        jest.advanceTimersByTime(STALL_REOPEN_MS * 2)
      })
      expect(result.current.state).toMatchObject({ phase: SESSION_PHASES.playing, attempt: 0 })
    })

    it('leaves a stream to its player, which says when the server let go of it', async () => {
      const { result, rerender } = await playing({ modes: [remux, transcode] })
      await rerender({ isWaiting: true })
      await act(async () => {
        jest.advanceTimersByTime(STALL_REOPEN_MS * 2)
      })
      expect(result.current.state).toMatchObject({ phase: SESSION_PHASES.playing, attempt: 0 })
    })
  })
})
