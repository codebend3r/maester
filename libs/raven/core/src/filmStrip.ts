import type { VideoFrames } from '@/contract'
import { withinLength } from '@/playedLine'

// How many frames a film strip shows on each side of the one in its middle.
export const STRIP_REACH = 2

// How many more it draws past each edge, unseen, so each is loaded by its turn to show.
const STRIP_AHEAD = 2

/**
 * One frame of the strip: which of the video's frames it is, and its place, 0 in the middle, 1 the
 * next one on and -1 the one before.
 */
export type StripFrame = { index: number; place: number; isShown: boolean }

type FilmStripOfProps = { frames: VideoFrames; at: number }

const PLACES = Array.from(
  { length: (STRIP_REACH + STRIP_AHEAD) * 2 + 1 },
  (_, index) => index - STRIP_REACH - STRIP_AHEAD,
)

/**
 * The frames around `at` seconds, of those ready: the nearest in the middle and its neighbours
 * either side, none past the video's ends. While only some are made the neighbours stand further
 * apart in the video. Empty while none are ready.
 */
export const filmStripOf = ({ frames, at }: FilmStripOfProps): StripFrame[] => {
  const { interval, count, step } = frames
  if (step === null || count === 0) return []
  const last = Math.floor((count - 1) / step)
  const middle = withinLength({ value: Math.round(at / (interval * step)), length: last })
  return PLACES.filter((place) => middle + place >= 0 && middle + place <= last).map((place) => ({
    index: (middle + place) * step,
    place,
    isShown: Math.abs(place) <= STRIP_REACH,
  }))
}

type StripLeftOfProps = {
  place: number
  // How wide the frame in the middle stands, how wide each other one does, and the space between.
  middle: number
  side: number
  gap: number
}

// Where a frame's left edge stands from the strip's middle: the middle one across it, each next one past the last.
export const stripLeftOf = ({ place, middle, side, gap }: StripLeftOfProps): number => {
  if (place === 0) return -middle / 2
  const outward = middle / 2 + gap + (Math.abs(place) - 1) * (side + gap)
  return place > 0 ? outward : -outward - side
}

// How strongly the frames beside the middle one show, 0 to 1.
const STRIP_SIDE_OPACITY = 0.55

type StripOpacityOfProps = Pick<StripFrame, 'place' | 'isShown'>

// How strongly a frame shows, 0 to 1: the middle one whole, and one read ahead not at all.
export const stripOpacityOf = ({ place, isShown }: StripOpacityOfProps): number => {
  if (!isShown) return 0
  return place === 0 ? 1 : STRIP_SIDE_OPACITY
}
