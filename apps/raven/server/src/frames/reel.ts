import { type FramePlan, type FrameStep, framePlanOf } from '@/frames/framePlan'
import type { MediaFile } from '@/media/mediaIndex'

// How long a video no frame could be made of is left alone.
const RETRY_MS = 10 * 60 * 1000

// Frames that may fail before any is made: a file ffmpeg reads no picture from fails every time.
const FAILURES_BEFORE_ANY = 3

// The share of a video's frames that may fail once some are made, as those past a wrong end do.
const FAILURES_SHARE = 1 / 4

// What a reel is made from: the file as the index holds it.
export type SourceFile = Pick<
  MediaFile,
  'id' | 'path' | 'mtimeMs' | 'duration' | 'videoCodec' | 'hdr'
>

// One video's frames as they are made: what is ready, and how its making goes. Each step of it is a new reel.
export type Reel = Readonly<
  FramePlan & {
    mtimeMs: number
    frames: ReadonlyMap<number, Buffer>
    step: FrameStep | null
    failures: number
    isDone: boolean
    // When its making was given up, or null.
    gaveUpAt: number | null
  }
>

type NewReelProps = { file: SourceFile }

// A file's reel before any of its frames is made.
export const newReel = ({ file }: NewReelProps): Reel => {
  const plan = framePlanOf(file.videoCodec === null ? null : file.duration)
  return {
    ...plan,
    mtimeMs: file.mtimeMs,
    frames: new Map(),
    step: null,
    failures: 0,
    isDone: plan.count === 0,
    gaveUpAt: null,
  }
}

type WithFrameProps = { reel: Reel; index: number; frame: Buffer | null }

// The reel with one more frame tried: held at its place, or counted as failed when there is no picture.
export const withFrame = ({ reel, index, frame }: WithFrameProps): Reel =>
  frame === null || frame.length === 0
    ? { ...reel, failures: reel.failures + 1 }
    : { ...reel, frames: new Map([...reel.frames, [index, frame]]) }

// Whether so many frames failed that no more are worth trying.
export const isHopeless = ({ frames, failures, count }: Reel): boolean =>
  frames.size === 0 ? failures >= FAILURES_BEFORE_ANY : failures > count * FAILURES_SHARE

type FrameOfProps = { reel: Reel; index: number }

/**
 * The frame at `index`, or the nearest before it when that one failed, as one right at a video's
 * end does: a TV asks for every frame `step` says is ready. Null for one not reached yet.
 */
export const frameOf = ({ reel: { frames, step, count }, index }: FrameOfProps): Buffer | null => {
  const made = frames.get(index)
  if (made) return made
  if (step === null || index >= count || index % step !== 0) return null
  const before = Array.from(frames.keys())
    .toSorted((one, other) => one - other)
    .findLast((each) => each < index)
  return before === undefined ? null : (frames.get(before) ?? null)
}

// Whether a video given up on has been left alone long enough.
export const isWorthRetrying = ({ gaveUpAt }: Reel): boolean =>
  gaveUpAt !== null && Date.now() - gaveUpAt > RETRY_MS
