import { HLS_MAX_KEYFRAME_GAP_SECONDS, HLS_SEGMENT_SECONDS } from '@raven/core'

/**
 * `boundaries[k]` is segment `k`'s start in seconds and the last segment
 * ends at `duration`, both on the file's own clock.
 */
export type SegmentPlan = { boundaries: readonly number[]; duration: number }

const SECOND_MS = 1000
const SEGMENT_MS = HLS_SEGMENT_SECONDS * SECOND_MS
const MAX_GAP_MS = HLS_MAX_KEYFRAME_GAP_SECONDS * SECOND_MS

/**
 * Plans are computed in whole milliseconds so sums and differences of
 * three-decimal times never drift. A stored keyframe is already truncated to
 * three decimals, so this only undoes the float error of reading it.
 */
const toMs = (seconds: number): number => Math.round(seconds * SECOND_MS)
const toSeconds = (ms: number): number => ms / SECOND_MS

type FromMsProps = {
  boundariesMs: number[]
  durationMs: number
}

const fromMs = ({ boundariesMs, durationMs }: FromMsProps): SegmentPlan => ({
  boundaries: boundariesMs.map(toSeconds),
  duration: toSeconds(durationMs),
})

const spansMs = (plan: SegmentPlan): number[] => {
  const starts = plan.boundaries.map(toMs)
  return starts.map((start, index) => (starts[index + 1] ?? toMs(plan.duration)) - start)
}

type RemuxPlanProps = {
  keyframes: readonly number[]
  duration: number
}

/**
 * Cuts a remux's segments at its keyframes: the first at the first keyframe,
 * each next at the first keyframe six seconds or more after the last start.
 * Null when two boundaries, or the last one and the end, lie further apart
 * than a remux can bear; the caller answers 409.
 */
export const remuxPlan = ({ keyframes, duration }: RemuxPlanProps): SegmentPlan | null => {
  const durationMs = toMs(duration)
  const inside = keyframes.map(toMs).filter((keyframe) => keyframe < durationMs)
  const [first] = inside
  if (first === undefined) return null

  const boundariesMs = inside.reduce<number[]>(
    (boundaries, keyframe) => {
      const last = boundaries[boundaries.length - 1] ?? first
      // A greedy scan: each boundary hangs on the last one kept, and the rule's only fix mutates.
      // oxlint-disable-next-line oxc/no-accumulating-spread
      return keyframe >= last + SEGMENT_MS ? [...boundaries, keyframe] : boundaries
    },
    [first],
  )

  const isTooSparse = boundariesMs.some(
    (start, index) => (boundariesMs[index + 1] ?? durationMs) - start > MAX_GAP_MS,
  )
  return isTooSparse ? null : fromMs({ boundariesMs, durationMs })
}

type TranscodePlanProps = {
  start: number
  duration: number
  frameRate: number | null
}

/**
 * Cuts a transcode every six seconds from `start`, the video's first frame,
 * each boundary moved to the nearest frame of `frameRate` after it: six
 * seconds is not a whole number of frames at 23.976, and a cut between two
 * frames lands on whichever one a run's own start rounds to. The encoder is
 * told to put a keyframe at each boundary.
 */
export const transcodePlan = ({ start, duration, frameRate }: TranscodePlanProps): SegmentPlan => {
  const durationMs = toMs(duration)
  const count = Math.max(1, Math.ceil((durationMs - toMs(start)) / SEGMENT_MS))
  const offset = (index: number): number =>
    frameRate == null
      ? index * HLS_SEGMENT_SECONDS
      : Math.round(index * HLS_SEGMENT_SECONDS * frameRate) / frameRate
  return fromMs({
    boundariesMs: Array.from({ length: count }, (_, index) => toMs(start + offset(index))),
    durationMs,
  })
}

export const segmentDurations = (plan: SegmentPlan): number[] => spansMs(plan).map(toSeconds)

// How long the playlists run: from the first segment's start to the end.
export const playlistLength = (plan: SegmentPlan): number =>
  plan.duration - (plan.boundaries[0] ?? 0)

type RunSegmentTimesProps = { plan: SegmentPlan; from: number }

/**
 * The boundaries after segment `from`, relative to it, for ffmpeg's
 * `-segment_times`: the segment muxer reads them as offsets from the run's
 * first packet, not from the file's start.
 */
export const runSegmentTimes = ({ plan, from }: RunSegmentTimesProps): number[] => {
  const start = toMs(plan.boundaries[from] ?? 0)
  return plan.boundaries.slice(from + 1).map((boundary) => toSeconds(toMs(boundary) - start))
}

/**
 * Where a player opens a session: `offset` seconds into its playlists, which
 * the video playlist names as its start, and the `segment` holding it, which
 * the session converts first. A session opened at its start is at 0 and 0.
 */
export type PlanStart = { offset: number; segment: number }

export const PLAN_OPENING: PlanStart = { offset: 0, segment: 0 }

type PlanStartOfProps = { plan: SegmentPlan; at: number }

/**
 * Where a player asking to open at `at` seconds into the stream starts: the
 * segment whose span holds it. A spot at or past the end, or none, opens at
 * the start, since a player there plays nothing.
 */
export const planStartOf = ({ plan, at }: PlanStartOfProps): PlanStart => {
  const first = toMs(plan.boundaries[0] ?? 0)
  const atMs = toMs(at)
  if (atMs <= 0 || atMs >= toMs(plan.duration) - first) return PLAN_OPENING
  const segment = plan.boundaries.reduce(
    (holding, boundary, index) => (toMs(boundary) - first <= atMs ? index : holding),
    0,
  )
  return { offset: toSeconds(atMs), segment }
}
