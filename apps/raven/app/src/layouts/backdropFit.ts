const BACKDROP_RATIO = 16 / 9

// How much of a backdrop taller than its box is cut from its top: faces sit in the upper half.
const TOP_SHARE = 0.25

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
  const tall = Math.max(height, widest / BACKDROP_RATIO)
  const wide = tall * BACKDROP_RATIO
  return { width: wide, height: tall, left: (width - wide) / 2, top: (height - tall) * TOP_SHARE }
}
