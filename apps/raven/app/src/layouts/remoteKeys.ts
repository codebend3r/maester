import type { SkipStep } from '@raven/core'
import {
  KEY_ACTIONS,
  LONG_PRESSES,
  REMOTE_KEYS,
  type RemoteKey,
  isLongPress,
  pressedKeyOf,
} from '@raven/native/headless'

// Which way a held key carries the playhead: left back, right on, the rest not at all.
const SEEK_DIRECTIONS: Partial<Record<RemoteKey, SkipStep['direction']>> = {
  [REMOTE_KEYS.left]: -1,
  [REMOTE_KEYS.right]: 1,
}

// A held left or right: which way it goes, and whether the key is going down or coming up.
type HeldSeek = { direction: SkipStep['direction']; isDown: boolean }

type RemoteEventProps = {
  eventType: string
  eventKeyAction?: unknown
}

/**
 * A held left or right, going down or coming up; null for any other event. The fork names a held
 * key once as it goes down and once as it comes up, so what it drives runs between.
 */
export const heldSeekOf = ({ eventType, eventKeyAction }: RemoteEventProps): HeldSeek | null => {
  const direction = isLongPress(eventType) ? SEEK_DIRECTIONS[LONG_PRESSES[eventType]] : undefined
  return direction === undefined
    ? null
    : { direction, isDown: Number(eventKeyAction) === KEY_ACTIONS.down }
}

// Which way a left or right goes as it comes up, held or not; null for any other event.
export const releasedWayOf = (event: RemoteEventProps): SkipStep['direction'] | null => {
  const key = pressedKeyOf(event)
  return key === null ? null : (SEEK_DIRECTIONS[key] ?? null)
}

// What a press does beyond bringing the controls back: a skip one way, and a play or pause.
type RemoteAnswer = { skip: SkipStep['direction'] | null; shouldTogglePlay: boolean }

const NO_ANSWER: RemoteAnswer = { skip: null, shouldTogglePlay: false }

// What on the player the remote's focus is on.
export const REMOTE_HOLDERS = {
  // Nothing drawn: the hidden state's catcher, where left and right seek.
  catcher: 'catcher',
  controls: 'controls',
  // The up next card's buttons, which keep the remote whether or not the controls show.
  upNext: 'upNext',
  // Skip intro's card over the intro's first seconds, and Undo skip's after it skipped itself.
  intro: 'intro',
} as const

export type RemoteHolder = (typeof REMOTE_HOLDERS)[keyof typeof REMOTE_HOLDERS]

type RemoteHolderOfProps = {
  isVisible: boolean
  isUpNextOffered: boolean
  isIntroPrompting: boolean
}

/**
 * Who has the remote: the up next card while it is offered, else Skip intro's card while it
 * prompts, else the controls while they show.
 */
export const remoteHolderOf = ({
  isVisible,
  isUpNextOffered,
  isIntroPrompting,
}: RemoteHolderOfProps): RemoteHolder => {
  if (isUpNextOffered) return REMOTE_HOLDERS.upNext
  if (isIntroPrompting) return REMOTE_HOLDERS.intro
  return isVisible ? REMOTE_HOLDERS.controls : REMOTE_HOLDERS.catcher
}

// Where on the controls the remote is, by what left and right do there.
export const REMOTE_SPOTS = {
  // The line, where they seek.
  line: 'line',
  // The buttons, where they move the focus.
  buttons: 'buttons',
  // The chapters, opened, whose cards they move along.
  chapters: 'chapters',
} as const

export type RemoteSpot = (typeof REMOTE_SPOTS)[keyof typeof REMOTE_SPOTS]

// Where the remote is: who has it, and which spot of the controls it is on while they do.
type RemotePlace = { holder: RemoteHolder; spot: RemoteSpot }

type CanHoldAtProps = RemotePlace & {
  // Whether a picker's list is open over the player.
  isPicking: boolean
}

/**
 * Whether a held left or right runs the playhead. It does with the controls hidden and from
 * anywhere on them, Play or Pause included, where a press moves the focus instead: a paused video
 * has the remote there. The chapters, an open list and a card's buttons keep the key.
 */
export const canHoldAt = ({ holder, spot, isPicking }: CanHoldAtProps): boolean =>
  holder === REMOTE_HOLDERS.catcher ||
  (holder === REMOTE_HOLDERS.controls && spot !== REMOTE_SPOTS.chapters && !isPicking)

// Whether a press of left or right seeks: from the line, or while the controls are hidden.
const isSeekingAt = ({ holder, spot }: RemotePlace): boolean =>
  holder === REMOTE_HOLDERS.catcher ||
  (holder === REMOTE_HOLDERS.controls && spot === REMOTE_SPOTS.line)

type RemoteAnswerOfProps = RemotePlace & { key: RemoteKey; isPaused: boolean }

/**
 * What the d-pad player does with a press. Left and right skip (how far is the chrome's skip
 * ladder's to say) from the line, or while the controls are hidden, as the press brings them back;
 * on the buttons they move the focus instead, and only a hold seeks (`canHoldAt`). Rewind and fast
 * forward skip wherever the focus is, and the play keys play and pause. Every press brings the
 * controls back, which the chrome does for any key.
 */
export const remoteAnswerOf = ({
  key,
  holder,
  spot,
  isPaused,
}: RemoteAnswerOfProps): RemoteAnswer => {
  const isSeeking = isSeekingAt({ holder, spot })
  switch (key) {
    case REMOTE_KEYS.left:
      return isSeeking ? { ...NO_ANSWER, skip: -1 } : NO_ANSWER
    case REMOTE_KEYS.right:
      return isSeeking ? { ...NO_ANSWER, skip: 1 } : NO_ANSWER
    case REMOTE_KEYS.rewind:
      return { ...NO_ANSWER, skip: -1 }
    case REMOTE_KEYS.fastForward:
      return { ...NO_ANSWER, skip: 1 }
    case REMOTE_KEYS.playPause:
      return { ...NO_ANSWER, shouldTogglePlay: true }
    case REMOTE_KEYS.play:
      return { ...NO_ANSWER, shouldTogglePlay: isPaused }
    case REMOTE_KEYS.pause:
      return { ...NO_ANSWER, shouldTogglePlay: !isPaused }
    case REMOTE_KEYS.up:
    case REMOTE_KEYS.down:
    case REMOTE_KEYS.select:
      return NO_ANSWER
    default: {
      const unknown: never = key
      return unknown
    }
  }
}

// Where the remote's focus lands as the controls come up.
export const CONTROLS_LANDINGS = {
  // Play or Pause, in the middle of the transport.
  play: 'play',
  // The line, where left and right go on seeking.
  scrubber: 'scrubber',
} as const
export type ControlsLanding = (typeof CONTROLS_LANDINGS)[keyof typeof CONTROLS_LANDINGS]

type ControlsLandingOfProps = { isSeek: boolean }

/**
 * A press that seeks while the controls are hidden (left, right, rewind, fast forward, or a hold)
 * brings them up on the line, so the next press seeks again rather than move the focus off Play;
 * any other press brings them up on Play.
 */
export const controlsLandingOf = ({ isSeek }: ControlsLandingOfProps): ControlsLanding =>
  isSeek ? CONTROLS_LANDINGS.scrubber : CONTROLS_LANDINGS.play
