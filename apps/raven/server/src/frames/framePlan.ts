// The most frames made of a video, and the least time between two: a short one gets fewer.
const MOST_FRAMES = 240
const LEAST_INTERVAL_S = 5

// How many of a video's small frames there are, and how many seconds apart.
export type FramePlan = { interval: number; count: number }

// The frames of a video `duration` seconds long; none when its length is not known.
export const framePlanOf = (duration: number | null): FramePlan => {
  const seconds = duration ?? 0
  const interval = Math.max(LEAST_INTERVAL_S, seconds / MOST_FRAMES)
  return { interval, count: Math.min(MOST_FRAMES, Math.ceil(seconds / interval)) }
}

/**
 * How far apart the frames of each pass over a video stand: every eighth of them first, so the
 * whole video can be looked through early, then those between, down to every one.
 */
export const FRAME_STEPS = [8, 4, 2, 1] as const

export type FrameStep = (typeof FRAME_STEPS)[number]

type PassOfProps = { count: number; step: FrameStep }

// The frames the pass at `step` makes: every `step`-th, but those the pass before it made.
export const passOf = ({ count, step }: PassOfProps): number[] =>
  Array.from({ length: Math.ceil(count / step) }, (_, at) => at * step).filter(
    (index) => step === FRAME_STEPS[0] || index % (step * 2) !== 0,
  )
