import { formatDuration } from '@/format'
import { withinLength } from '@/playedLine'
import type { SkipStep } from '@/shortcuts'

// How often a hold moves the playhead along: often enough that its time reads as running.
export const HOLD_TICK_MS = 100

// The speeds a hold climbs, each held for `HOLD_CLIMB_MS` before the next; the last one stays.
const HOLD_RATES = [2, 3, 4, 5, 6] as const

const HOLD_CLIMB_MS = 1_500

/**
 * How much of the video 1× of a hold covers in a second: this share of its length, so a film and
 * an episode take the same time to cross, and never less than ten seconds of it. At 6× the whole
 * video goes by in forty seconds.
 */
const HOLD_PACE_SHARE = 1 / 240
const HOLD_PACE_LEAST_S = 10

// The speed a hold runs at once held for `heldMs`: 2× as it starts, up to 6×.
export const holdRateOf = (heldMs: number): number =>
  HOLD_RATES[Math.min(HOLD_RATES.length - 1, Math.max(0, Math.floor(heldMs / HOLD_CLIMB_MS)))] ??
  HOLD_RATES[0]

const holdPaceOf = (duration: number | null): number =>
  Math.max(HOLD_PACE_LEAST_S, (duration ?? 0) * HOLD_PACE_SHARE)

/**
 * A held left or right as it runs: which way, since when, the speed it is at, and, in seconds,
 * where it left the video and where it has carried the playhead.
 */
export type Hold = {
  direction: SkipStep['direction']
  startedAt: number
  tickedAt: number
  rate: number
  from: number
  at: number
}

type HoldSpanOfProps = Pick<Hold, 'from' | 'at'>

// How far a hold has carried the playhead, as every TV shows it: "+3:20" on, "-0:45" back.
export const holdSpanOf = ({ from, at }: HoldSpanOfProps): string =>
  `${at < from ? '-' : '+'}${formatDuration(Math.abs(at - from))}`

type StartHoldProps = Pick<Hold, 'direction' | 'at'> & { now: number }

// A hold as the key goes down: where the video is, at the first speed.
export const startHold = ({ direction, at, now }: StartHoldProps): Hold => ({
  direction,
  startedAt: now,
  tickedAt: now,
  rate: holdRateOf(0),
  from: at,
  at,
})

type RunHoldProps = { hold: Hold; now: number; duration: number | null }

/**
 * A hold carried on to `now`, on every TV: by its speed and the time since the last tick, so a
 * late tick loses nothing, and never past the start or the end. As the key comes up the player
 * seeks once, to where it got.
 */
export const runHold = ({ hold, now, duration }: RunHoldProps): Hold => {
  const rate = holdRateOf(now - hold.startedAt)
  const seconds = (now - hold.tickedAt) / 1_000
  const moved = hold.at + hold.direction * rate * holdPaceOf(duration) * seconds
  const at = withinLength({ value: moved, length: duration ?? Infinity })
  return { ...hold, rate, tickedAt: now, at }
}
