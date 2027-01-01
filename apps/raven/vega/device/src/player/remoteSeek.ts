import {
  HOLD_TICK_MS,
  type Hold,
  type SkipStep,
  runHold,
  startHold,
  stepSkip,
  withinLength,
} from '@raven/core'

import {
  KEY_DOWN,
  type RemoteEvent,
  isHoldButton,
  isPlayButton,
  seekDirectionOf,
} from '@/player/remote'

// How long a key is down before it is a hold rather than a press.
export const HOLD_AFTER_MS = 300

// What brought the player's foot up: a press's skip, a held key's run, or playing and pausing, which moved nothing.
export const SEEK_MARKS = { skip: 'skip', hold: 'hold', still: 'still' } as const

type SeekMark =
  | { kind: typeof SEEK_MARKS.skip; step: SkipStep }
  | { kind: typeof SEEK_MARKS.hold; hold: Hold }
  | { kind: typeof SEEK_MARKS.still }

// A seek, or a stand, as the player shows it: what made it, and in seconds where from, where to and of how long.
export type SeekShown = { mark: SeekMark; from: number; at: number; duration: number }

// What the remote drives of the video, `VideoPlayer`'s own names.
export type SeekableVideo = {
  currentTime: number
  readonly duration: number
  readonly paused: boolean
  play: () => Promise<void>
  pause: () => void
}

type SeekToProps = { video: Pick<SeekableVideo, 'currentTime'>; at: number }

// Moves the video to `at`, in seconds.
export const seekTo = ({ video, at }: SeekToProps): void => {
  video.currentTime = at
}

type RemoteSeekForProps = {
  // The video on screen now; null until it has loaded.
  videoOf: () => SeekableVideo | null
  onShown: (shown: SeekShown | null) => void
  // How long the foot lingers after the last press while the video plays, in milliseconds.
  lingerMsOf: () => number
}

type RemoteSeek = { respond: (event: RemoteEvent) => void; stop: () => void }

type PressProps = { direction: SkipStep['direction']; canHold: boolean }

// A wait the remote may have to end early; null for none.
type Timer = ReturnType<typeof setTimeout> | null

// Where Left or Right, or a skip button, is: up, down as a press, or held long enough to run the playhead.
const KEY_STATES = { up: 'up', pressed: 'pressed', held: 'held' } as const

type KeyState =
  | { kind: typeof KEY_STATES.up }
  | {
      kind: typeof KEY_STATES.pressed
      direction: SkipStep['direction']
      // What turns the press into a hold; null for a button that only skips.
      timer: Timer
    }
  | {
      kind: typeof KEY_STATES.held
      direction: SkipStep['direction']
      ticker: ReturnType<typeof setInterval>
      hold: Hold
      shouldPlayOn: boolean
    }

const KEY_UP: KeyState = { kind: KEY_STATES.up }

type HeldKey = Extract<KeyState, { kind: typeof KEY_STATES.held }>

const endWait = (timer: Timer): void => {
  if (timer !== null) clearTimeout(timer)
}

const playOn = (video: SeekableVideo): void => void video.play().catch(() => undefined)

type TimedVideo = Pick<SeekableVideo, 'duration'>

type ShowHoldProps = { video: TimedVideo; hold: Hold }

type ShowStillProps = { video: TimedVideo; at: number }

// How long the video is; null while its player does not know, or for a live stream.
export const lengthOf = (video: TimedVideo): number | null =>
  Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null

/**
 * The remote on Fire TV's player. A press of Left or Right skips by core's ladder, as it comes
 * up: 10 seconds, then 20 and 30 as presses follow quickly, and so do the skip buttons. Left or
 * Right held, the picture stands still while the playhead runs, from 2× up to 6× the longer it is
 * held, and the video seeks there once as the key comes up, then plays on if it was playing and
 * stays paused on the new frame if it was not. Select and Play/Pause play or pause. `onShown`
 * hears what to draw of it, null for nothing: the foot goes `lingerMsOf` after the last press,
 * and stays while the video is paused. `stop` lets go of every timer as the player leaves.
 */
export const remoteSeekFor = ({ videoOf, onShown, lingerMsOf }: RemoteSeekForProps): RemoteSeek => {
  let key: KeyState = KEY_UP
  let lastSkip: SkipStep | null = null
  let hiding: Timer = null

  // Puts the key up, letting go of the timer it was down with.
  const letGo = () => {
    if (key.kind === KEY_STATES.pressed) endWait(key.timer)
    if (key.kind === KEY_STATES.held) clearInterval(key.ticker)
    key = KEY_UP
  }

  // The time and the line alone, with the video at `at`.
  const showStill = ({ video, at }: ShowStillProps) =>
    onShown({
      mark: { kind: SEEK_MARKS.still },
      from: at,
      at,
      duration: lengthOf(video) ?? 0,
    })

  const hideLater = () => {
    endWait(hiding)
    hiding = setTimeout(() => {
      const video = videoOf()
      if (video !== null && video.paused) showStill({ video, at: video.currentTime })
      else onShown(null)
    }, lingerMsOf())
  }

  const showHold = ({ video, hold }: ShowHoldProps) =>
    onShown({
      mark: { kind: SEEK_MARKS.hold, hold },
      from: hold.from,
      at: hold.at,
      duration: lengthOf(video) ?? 0,
    })

  const tick = () => {
    const video = videoOf()
    if (key.kind !== KEY_STATES.held || video === null) return
    const hold = runHold({ hold: key.hold, now: Date.now(), duration: lengthOf(video) })
    key = { ...key, hold }
    showHold({ video, hold })
  }

  const beginHold = (direction: SkipStep['direction']) => {
    const video = videoOf()
    if (video === null) return
    endWait(hiding)
    const hold = startHold({ direction, at: video.currentTime, now: Date.now() })
    const ticker = setInterval(tick, HOLD_TICK_MS)
    key = { kind: KEY_STATES.held, direction, ticker, hold, shouldPlayOn: !video.paused }
    video.pause()
    showHold({ video, hold })
  }

  const endHold = ({ hold, shouldPlayOn }: HeldKey) => {
    const video = videoOf()
    if (video === null) {
      onShown(null)
      return
    }
    seekTo({ video, at: hold.at })
    showStill({ video, at: hold.at })
    if (shouldPlayOn) playOn(video)
    hideLater()
  }

  const skip = (direction: SkipStep['direction']) => {
    const video = videoOf()
    if (video === null) return
    const step = stepSkip({ last: lastSkip, direction, at: Date.now() })
    lastSkip = step
    const from = video.currentTime
    const duration = lengthOf(video)
    const at = withinLength({
      value: from + step.seconds * step.direction,
      length: duration ?? Infinity,
    })
    seekTo({ video, at })
    onShown({ mark: { kind: SEEK_MARKS.skip, step }, from, at, duration: duration ?? 0 })
    hideLater()
  }

  const press = ({ direction, canHold }: PressProps) => {
    // A held key's repeats, and any other key while one is held, change nothing.
    if (key.kind !== KEY_STATES.up) return
    const timer = canHold ? setTimeout(() => beginHold(direction), HOLD_AFTER_MS) : null
    key = { kind: KEY_STATES.pressed, direction, timer }
  }

  const release = (direction: SkipStep['direction']) => {
    const was = key
    // A second key let go while the first is still down is not the hold's to end.
    if (was.kind !== KEY_STATES.up && was.direction !== direction) return
    letGo()
    if (was.kind === KEY_STATES.held) endHold(was)
    else skip(direction)
  }

  return {
    respond: ({ eventType, eventKeyAction }) => {
      const isDown = eventKeyAction === KEY_DOWN
      const direction = seekDirectionOf(eventType)
      if (direction !== null) {
        if (isDown) press({ direction, canHold: isHoldButton(eventType) })
        else release(direction)
        return
      }
      if (isDown || key.kind === KEY_STATES.held || !isPlayButton(eventType)) return
      const video = videoOf()
      if (video === null) return
      if (video.paused) playOn(video)
      else video.pause()
      showStill({ video, at: video.currentTime })
      hideLater()
    },
    stop: () => {
      letGo()
      endWait(hiding)
    },
  }
}
