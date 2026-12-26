import { SIZES } from '@/theme/appTheme'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'

// The lengths a card's strip of scores is drawn with.
export type StripScale = {
  // The score's type size, and its source's name's.
  figure: number
  source: number
  bar: number
  // The room over and under the bar, and around a score.
  gap: number
  padding: number
  radius: number
  // The widest card whose scores stand two by two, at the standard text size.
  twoUpUpTo: number
}

// The lengths a Requests poster's words are drawn with, its strip of scores among them.
export type CaptionScale = {
  name: number
  // The day it comes out and every line under it, and the word before the day.
  day: number
  word: number
  // The dot before where its request stands.
  dot: number
  // The room between its lines.
  gap: number
  strip: StripScale
}

const TOUCH = {
  name: SIZES.textSm,
  day: SIZES.textXs,
  word: SIZES.text2xs,
  dot: SIZES.space1,
  gap: SIZES.space1,
  strip: {
    figure: SIZES.textSm,
    source: SIZES.text3xs,
    bar: 2,
    gap: SIZES.space0,
    padding: SIZES.space0,
    radius: SIZES.radius,
    twoUpUpTo: 152,
  },
} as const satisfies CaptionScale

// From the web's 14rem up a card's scores are drawn larger, as a tablet's posters have the room for.
const LARGE_FROM = 14 * 16

const TOUCH_LARGE = {
  ...TOUCH,
  name: SIZES.text,
  strip: {
    ...TOUCH.strip,
    figure: SIZES.textLg,
    source: SIZES.textSm,
    bar: 3,
    padding: SIZES.space1,
    radius: SIZES.radiusLg,
  },
} as const satisfies CaptionScale

// How a poster's words are drawn under the thumb, by how wide it stands.
export const touchCaptionScaleOf = (width: number): CaptionScale =>
  width >= LARGE_FROM ? TOUCH_LARGE : TOUCH

// The same words read from the sofa, on a 1920 point screen's lengths.
export const TV_CAPTION_SCALE = {
  name: tvSize(19.5),
  day: tvSize(17),
  word: tvSize(14.5),
  dot: tvSize(9),
  gap: tvSize(9),
  strip: {
    figure: tvSize(18),
    source: tvSize(13),
    bar: tvSize(3),
    gap: tvSize(4),
    padding: tvSize(6),
    radius: TV_SIZES.radius,
    twoUpUpTo: tvSize(198),
  },
} as const satisfies CaptionScale
