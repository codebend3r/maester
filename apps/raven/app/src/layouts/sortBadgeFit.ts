import { INPUT_KINDS, type InputKind } from '@/platform/platform'

// The least and most a length may stand, and its share of the poster's width between them: on a TV, on a 1920 point screen.
type Span = { share: number; least: number; most: number }

// How wide a score's ring stands: as large beside its poster as the sofa needs, and in the hand the web's 2.5rem, a little more on a tablet's wide posters.
const RINGS = {
  [INPUT_KINDS.focus]: { share: 0.3, least: 52, most: 80 },
  [INPUT_KINDS.touch]: { share: 0.25, least: 40, most: 48 },
} as const satisfies Record<InputKind, Span>

// How large a pill's words stand; the least still fits a whole day across the smallest grid's posters.
const WORDS: Span = { share: 0.097, least: 14, most: 26 }

// How far a badge keeps from the poster's corner.
const INSET: Span = { share: 0.055, least: 6, most: 12 }

// A ring's figure and its band against its width.
const FIGURE_SHARE = 0.36
const BAND_SHARE = 0.085

// The room inside a pill, over and beside its words, against their size.
const PILL_PADDING = { over: 0.32, beside: 0.6 } as const

// The lengths a sort badge is drawn with.
export type SortBadgeFit = {
  inset: number
  ring: { size: number; band: number; figure: number }
  // `most` is the widest a pill may stand, inside the poster on both sides.
  pill: { words: number; over: number; beside: number; most: number }
}

type SortBadgeFitOfProps = {
  // Whether the poster is seen from the sofa or held in the hand.
  input: InputKind
  // The poster's width as it is drawn.
  width: number
  // How long a point of a 1920 point screen is on this TV; 1 under the thumb.
  point: number
}

// How a sort badge is sized for its poster, so it reads from the sofa or the hand at every grid size and stays on the picture.
export const sortBadgeFitOf = ({ input, width, point }: SortBadgeFitOfProps): SortBadgeFit => {
  const within = ({ share, least, most }: Span): number =>
    Math.min(most * point, Math.max(least * point, width * share))
  // In whole points, since an SVG on Android is cut off at the last whole one.
  const size = Math.round(within(RINGS[input]))
  const words = within(WORDS)
  const inset = within(INSET)
  return {
    inset,
    ring: { size, band: size * BAND_SHARE, figure: size * FIGURE_SHARE },
    pill: {
      words,
      over: words * PILL_PADDING.over,
      beside: words * PILL_PADDING.beside,
      most: width - 2 * inset,
    },
  }
}
