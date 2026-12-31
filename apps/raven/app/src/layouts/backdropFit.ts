// A picture's width over its height, by what it is.
export const PICTURE_RATIOS = { poster: 2 / 3, backdrop: 16 / 9 } as const

// How much of a backdrop taller than its box is cut from its top: faces sit in the upper half.
const TOP_SHARE = 0.25

type CoverWidthOfProps = { width: number; height: number; ratio: number }

// How wide a picture of this shape is drawn to cover a box, its sides cut off where the box is the taller.
export const coverWidthOf = ({ width, height, ratio }: CoverWidthOfProps): number =>
  Math.max(width, height * ratio)

type BackdropFitProps = {
  // The box the backdrop shows through.
  width: number
  height: number
  // The widest the box ever stands, which the backdrop covers; its own width where that never changes.
  widest?: number
}

type BackdropFit = { width: number; height: number; left: number; top: number }

/**
 * Where a 16:9 backdrop lies to cover a box, centred side to side. Its size follows the box's
 * widest, so a box that changes width shows more or less of one picture, never read again.
 */
export const backdropFitOf = ({ width, height, widest = width }: BackdropFitProps): BackdropFit => {
  const wide = coverWidthOf({ width: widest, height, ratio: PICTURE_RATIOS.backdrop })
  const tall = wide / PICTURE_RATIOS.backdrop
  return { width: wide, height: tall, left: (width - wide) / 2, top: (height - tall) * TOP_SHARE }
}
