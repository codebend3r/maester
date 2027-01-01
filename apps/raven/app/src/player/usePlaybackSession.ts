import {
  type MediaItem,
  PLAYBACK_MODES,
  type PlaybackMode,
  type StreamQuality,
  SESSION_EVENTS,
  SESSION_PHASES,
  type SessionEvent,
  type SessionState,
  hasWayBelow,
  initialSession,
  modeOf,
  sessionReducer,
  sourcedOf,
} from '@raven/core'
import {
  type MediaSources,
  type SidecarSource,
  type SourceOutcome,
  useCookieVersion,
} from '@raven/native/headless'
import { useEffect, useEffectEvent, useReducer } from 'react'

import type { IsServed } from '@/player/stallCheck'

// How long a source may take to load before the ladder steps down from it.
export const LOAD_TIMEOUT_MS = 15_000

/**
 * How long a direct play may wait for data before the server is asked whether it still hands the
 * file out. The server keeps a file's ticket opening it past the ticket's five minutes, so this
 * is the safety net for a pass that ended (its 12 hours, an account recheck, the pass cap, a
 * restart): AVPlayer answered a file's refused ranges (401) with a dozen seconds of retries and
 * then a stall it never reported as an error, so the stall is the only word of it. A server that
 * still answers means the link is only slow: the player keeps its buffer and waits another round.
 */
export const STALL_REOPEN_MS = 10_000

/**
 * A source the server handed out: what the player loads and the headers it sends, with the
 * sidecar subtitles a file played as it is loads beside it, addressed by the same ticket.
 */
export type Sourced = Extract<SourceOutcome, { ok: true }> & { sidecars: readonly SidecarSource[] }

// The ladder as this app walks it, holding the sources it loads.
export type PlaybackSession = SessionState<Sourced>

type UsePlaybackSessionProps = {
  media: Pick<MediaItem, 'id'>
  modes: readonly PlaybackMode[]
  at: number
  audio: number | null
  problems: readonly string[]
  // The size a transcode asks while the viewer has picked none: the plan's own; null for the server's.
  preferred: StreamQuality | null
  sources: MediaSources
  // The sidecar subtitle tracks the player loads beside a file played as it is, by id.
  sidecars: readonly string[]
  // Whether the player is waiting for data, as its buffering says.
  isWaiting: boolean
  // Where the video is, in seconds, as the screen draws it: a stall lasts only while it stands still.
  clock: number
  // Whether the server still hands out a stalled direct play's file.
  isServed: IsServed
}

/**
 * Plays `media` down its plan's ladder: asks `sources` for each way's source in turn, steps
 * down when the player says one failed or it has not loaded in time, opens a direct play again
 * from its `clock` once it has waited for data (`isWaiting`) `STALL_REOPEN_MS` with the clock
 * standing still and `isServed` says the server let go of its file, and asks again after a
 * refusal once the server's cookies change, as an unlock changes them.
 */
// A stall's watch: whether it is still the current one, and the round it waits on.
type StallWatch = { isCurrent: boolean; timer: ReturnType<typeof setTimeout> | null }

export const usePlaybackSession = ({
  media,
  modes,
  at,
  audio,
  problems,
  preferred,
  sources,
  sidecars,
  isWaiting,
  clock,
  isServed,
}: UsePlaybackSessionProps): {
  state: PlaybackSession
  dispatch: (event: SessionEvent<Sourced>) => void
} => {
  const [state, dispatch] = useReducer(
    sessionReducer<Sourced>,
    { modes, at, audio, problems },
    initialSession<Sourced>,
  )
  const phase = state.phase
  const attempt = phase === SESSION_PHASES.failed ? null : state.attempt
  const isTimed = hasWayBelow(state)
  const isDirectStall =
    isWaiting && phase === SESSION_PHASES.playing && modeOf(state) === PLAYBACK_MODES.direct

  const ask = useEffectEvent((asked: number) => {
    const status = { isCurrent: true }
    const mode = modeOf(state)
    if (state.phase !== SESSION_PHASES.sourcing || mode === null) return () => undefined
    const { at: from } = state
    const isTranscode = mode === PLAYBACK_MODES.transcode
    // Only a file played as it is takes sidecars beside it: a stream's renditions carry them.
    const trackIds = mode === PLAYBACK_MODES.direct ? sidecars : []
    Promise.all([
      sources.source({
        media,
        mode,
        audio: state.audio,
        burn: isTranscode ? state.burn : null,
        quality: isTranscode ? state.quality : null,
        preferred,
        start: from,
      }),
      sources.sidecars({ mediaId: media.id, trackIds }),
    ]).then(
      ([source, beside]) => {
        if (!status.isCurrent) return
        const outcome = source.ok ? { ...source, sidecars: beside } : source
        dispatch({ type: SESSION_EVENTS.sourced, attempt: asked, outcome })
      },
      // `source` answers every request with an outcome; should one still reject, the next way is tried.
      () => {
        if (status.isCurrent) dispatch({ type: SESSION_EVENTS.failed, attempt: asked, at: from })
      },
    )
    return () => {
      status.isCurrent = false
    }
  })

  useEffect(() => {
    if (phase !== SESSION_PHASES.sourcing || attempt === null) return undefined
    return ask(attempt)
  }, [phase, attempt])

  useEffect(() => {
    if (phase !== SESSION_PHASES.loading || attempt === null || !isTimed) return undefined
    const timer = setTimeout(
      () => dispatch({ type: SESSION_EVENTS.timedOut, attempt }),
      LOAD_TIMEOUT_MS,
    )
    return () => clearTimeout(timer)
  }, [phase, attempt, isTimed])

  // Whether the server still hands out the file the player stalls on; never rejects.
  const isStillHanded = useEffectEvent((): Promise<boolean> => {
    const sourced = sourcedOf(state)
    if (sourced === null) return Promise.resolve(true)
    return isServed({ source: sourced.source }).catch(() => false)
  })

  useEffect(() => {
    if (!isDirectStall || attempt === null) return undefined
    const watch: StallWatch = {
      isCurrent: true,
      timer: null,
    }
    // Waits a round, then asks the server: an answer waits another round, a letting go reopens.
    const waitRound = () => {
      watch.timer = setTimeout(() => {
        isStillHanded().then(
          (isHanded) => {
            if (!watch.isCurrent) return
            if (isHanded) return waitRound()
            dispatch({ type: SESSION_EVENTS.dropped, attempt, at: clock })
          },
          () => undefined,
        )
      }, STALL_REOPEN_MS)
    }
    waitRound()
    return () => {
      watch.isCurrent = false
      if (watch.timer !== null) clearTimeout(watch.timer)
    }
  }, [isDirectStall, attempt, clock])

  useEffect(() => {
    if (phase !== SESSION_PHASES.refused) return undefined
    return useCookieVersion.subscribe(() => dispatch({ type: SESSION_EVENTS.retried }))
  }, [phase])

  return { state, dispatch }
}
