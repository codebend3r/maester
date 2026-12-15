import {
  type ApiClient,
  type MediaItem,
  type PlaybackAttempt,
  type PlaybackDiagnostics,
  type PlaybackMode,
  DEFAULT_PLAYBACK_SETTINGS,
  PICTURE_SUBTITLES,
  PLAYBACK_MODES,
  offeredQualities,
  planPlayback,
  preferredQualityOf,
} from '@raven/core'
import { useMemo, useReducer } from 'react'
import { browserCanPlay, browserCanStream } from '@raven/ui/canPlay'
import { useQuery } from '@tanstack/react-query'
import { playerQueriesFor, usePlayerPrefs } from '@raven/ui/headless'
import { originalDetails } from '@/player/playbackFacts'
import { PICK_KINDS, type PlayPick, type PlayChoices, choiceGroups } from '@/player/playChoices'
import type { Rendition } from '@/player/rendition'
import type { Delivery } from '@/player/streamSource'

// The ways to play, best first, for one audio track; a step down belongs to one ladder.
type Ladder = { modes: readonly PlaybackMode[]; audio: number | null }

type SameLadderProps = { a: Ladder; b: Ladder }

const sameLadder = ({ a, b }: SameLadderProps): boolean =>
  a.audio === b.audio &&
  a.modes.length === b.modes.length &&
  a.modes.every((mode, index) => mode === b.modes[index])

type WaysOfProps = {
  modes: readonly PlaybackMode[]
  // The viewer chose to try the original though the plan has no way.
  isForced: boolean
  // A picture subtitle is burned in, which only a transcode does.
  isBurning: boolean
}

// The ways to play, best first: the plan's, or the transcode alone for a burn, or the original when forced.
const waysOf = ({ modes, isForced, isBurning }: WaysOfProps): readonly PlaybackMode[] => {
  if (isBurning) return [PLAYBACK_MODES.transcode]
  return modes.length === 0 && isForced ? [PLAYBACK_MODES.direct] : modes
}

// A way of playing the connection could not carry, and what it did carry.
export type StepDown = { from: PlaybackMode; delivery: Delivery }

// Why the way being played failed, and what the picture was doing then, for a report.
export type PlaybackFailure = Omit<PlaybackAttempt, 'mode'>

// How the ladder went, as a report carries it.
export type LadderFacts = NonNullable<PlaybackDiagnostics['playback']>

export const PLAYBACK_STATUSES = {
  waiting: 'waiting',
  unplayable: 'unplayable',
  playing: 'playing',
} as const

export type PlaybackStatus =
  // What picks the first source, the server's playback settings, is on its way.
  | { status: typeof PLAYBACK_STATUSES.waiting }
  | {
      status: typeof PLAYBACK_STATUSES.unplayable
      problems: string[]
      tryAnyway: (() => void) | null
      facts: LadderFacts
    }
  /**
   * `fail` steps down to the next way, or gives up once none is left. `slow`
   * steps down to a transcode, the one way lighter on the connection; it is
   * null when there is none below.
   */
  | {
      status: typeof PLAYBACK_STATUSES.playing
      rendition: Rendition
      fail: (failure: PlaybackFailure) => void
      slow: ((delivery: Delivery) => void) | null
      // Why this is a transcode, when the connection is the reason.
      steppedDown: StepDown | null
      choices: PlayChoices
    }

// What the viewer and the player have said so far about how this file plays.
type LadderState = {
  // The viewer chose to try the original though the plan has no way.
  isForced: boolean
  // Where a failure left the ladder: the step below the way that failed, on that ladder.
  fallback: { ladder: Ladder; step: number } | null
  // Why the last way failed, once none was left below it.
  failure: string | null
  steppedDown: StepDown | null
  picked: PlayPick | null
  attempts: readonly PlaybackAttempt[]
}

const INITIAL_LADDER: LadderState = {
  isForced: false,
  fallback: null,
  failure: null,
  steppedDown: null,
  picked: null,
  attempts: [],
}

const LADDER_EVENTS = {
  forced: 'forced',
  failed: 'failed',
  slowed: 'slowed',
  picked: 'picked',
} as const

type LadderEvent =
  | { type: typeof LADDER_EVENTS.forced }
  /**
   * A way failed: the way to play instead when the device's preferred size was the one failing,
   * else the step below it on its ladder, or none when it was the last, in which case the
   * attempt's message is why nothing plays.
   */
  | {
      type: typeof LADDER_EVENTS.failed
      attempt: PlaybackAttempt
      instead: PlayPick | null
      below: { ladder: Ladder; step: number } | null
    }
  | { type: typeof LADDER_EVENTS.slowed; steppedDown: StepDown }
  // A pick starts over from there: what failed or was too slow before no longer holds.
  | { type: typeof LADDER_EVENTS.picked; pick: PlayPick }

const ladderReducer = (state: LadderState, event: LadderEvent): LadderState => {
  switch (event.type) {
    case LADDER_EVENTS.forced:
      return { ...state, isForced: true }
    case LADDER_EVENTS.failed: {
      const attempts = [...state.attempts, event.attempt]
      if (event.instead !== null) return { ...state, attempts, picked: event.instead }
      if (event.below !== null) return { ...state, attempts, fallback: event.below }
      return { ...state, attempts, failure: event.attempt.message }
    }
    case LADDER_EVENTS.slowed:
      return { ...state, steppedDown: event.steppedDown }
    case LADDER_EVENTS.picked:
      return { ...state, picked: event.pick, fallback: null, steppedDown: null }
    default: {
      const unknown: never = event
      return unknown
    }
  }
}

type UsePlaybackLadderProps = {
  media: MediaItem
  api: ApiClient
  audio: number | null
  isDefaultAudio: boolean
  // A picture subtitle's track id: only a transcode can burn it into the picture.
  burn: string | null
}

/**
 * How to play a file. The original goes straight to the browser when it can
 * take it; otherwise, or for any audio track but the default, the server
 * converts it. When a way fails mid-play, the next one down is tried, and
 * only when every way has failed is the file unplayable. A new audio track
 * starts again at the top, unless the connection already proved too slow
 * for anything but a transcode: that holds for the rest of the playback.
 * The viewer can pick any way the plan offers; it starts there, and a
 * failure steps down from it. A file larger than the quality this device
 * prefers starts converted down to it, as though the viewer had picked that
 * size; a pick by hand outranks it, and so does its failure, which goes
 * back to the plan's best way. Away from home the server holds a transcode
 * to the remote limit itself.
 */
export const usePlaybackLadder = ({
  media,
  api,
  audio,
  isDefaultAudio,
  burn,
}: UsePlaybackLadderProps): PlaybackStatus => {
  const settings = useQuery(playerQueriesFor(api).playbackSettings)
  const policy = settings.data?.settings ?? (settings.isError ? DEFAULT_PLAYBACK_SETTINGS : null)
  const plan = useMemo(
    () =>
      policy &&
      planPlayback({
        media,
        canPlay: browserCanPlay,
        canStream: browserCanStream,
        defaultAudio: isDefaultAudio,
        policy,
      }),
    [media, isDefaultAudio, policy],
  )
  const [{ isForced, fallback, failure, steppedDown, picked: byHand, attempts }, dispatch] =
    useReducer(ladderReducer, INITIAL_LADDER)
  const videoQuality = usePlayerPrefs((prefs) => prefs.videoQuality)

  /**
   * The server's settings say whether to force the original file and what it
   * converts; a plan made without them starts a stream it may refuse.
   */
  if (!plan) return { status: PLAYBACK_STATUSES.waiting }

  const canConvert = plan.modes.includes(PLAYBACK_MODES.transcode)
  const qualities = canConvert
    ? offeredQualities({
        media,
        maxHeight: policy?.maxHeight ?? DEFAULT_PLAYBACK_SETTINGS.maxHeight,
      })
    : []
  const preferred = preferredQualityOf({ media, offered: qualities, preferred: videoQuality })
  const preference: PlayPick | null =
    preferred == null ? null : { kind: PICK_KINDS.size, quality: preferred }
  const picked = byHand ?? preference
  const isBurning = burn !== null && canConvert
  const ladder: Ladder = {
    modes: waysOf({ modes: plan.modes, isForced, isBurning }),
    audio,
  }
  const failedStep =
    fallback != null && sameLadder({ a: fallback.ladder, b: ladder }) ? fallback.step : 0
  const lighter = ladder.modes.indexOf(PLAYBACK_MODES.transcode)
  const pickedMode = (() => {
    if (picked == null) return null
    return picked.kind === PICK_KINDS.mode ? picked.mode : PLAYBACK_MODES.transcode
  })()
  const pickedStep = pickedMode == null ? -1 : ladder.modes.indexOf(pickedMode)
  const stepped = steppedDown != null && lighter >= 0 ? Math.max(failedStep, lighter) : failedStep
  const step = Math.max(stepped, pickedStep)
  const mode = ladder.modes[step]
  if (failure != null || mode == null) {
    return {
      status: PLAYBACK_STATUSES.unplayable,
      problems: failure != null ? [failure, ...plan.problems] : plan.problems,
      tryAnyway:
        failure == null && !isForced ? () => dispatch({ type: LADDER_EVENTS.forced }) : null,
      facts: {
        modes: [...ladder.modes],
        attempts: [...attempts],
        isForced,
        steppedDown: steppedDown && {
          from: steppedDown.from,
          delivered: steppedDown.delivery.delivered,
          needed: steppedDown.delivery.needed,
        },
        settings: settings.data?.settings ?? null,
      },
    }
  }
  const isConverting = mode === PLAYBACK_MODES.transcode
  const rendition: Rendition = {
    mode,
    quality: isConverting && picked?.kind === PICK_KINDS.size ? picked.quality : null,
    // A burn's ladder is the transcode alone, so a burning rendition is always converting.
    burn: isBurning ? burn : null,
  }
  return {
    status: PLAYBACK_STATUSES.playing,
    rendition,
    fail: (failed) => {
      const [best] = ladder.modes
      // The preferred size was never asked for by hand, so its failure plays the plan's best way instead.
      const isPreferenceFailing = byHand == null && preference != null && best !== mode
      dispatch({
        type: LADDER_EVENTS.failed,
        attempt: { mode, ...failed },
        instead: isPreferenceFailing && best != null ? { kind: PICK_KINDS.mode, mode: best } : null,
        below: step + 1 < ladder.modes.length ? { ladder, step: step + 1 } : null,
      })
    },
    slow:
      lighter > step
        ? (delivery) =>
            dispatch({ type: LADDER_EVENTS.slowed, steppedDown: { from: mode, delivery } })
        : null,
    steppedDown: isConverting ? steppedDown : null,
    choices: {
      pictures: canConvert ? PICTURE_SUBTITLES.burned : PICTURE_SUBTITLES.hidden,
      groups: choiceGroups({
        modes: ladder.modes,
        rendition,
        qualities,
        original: originalDetails(media),
      }),
      select: (pick) => dispatch({ type: LADDER_EVENTS.picked, pick }),
    },
  }
}
