// How far each half of a ring's arc is turned into view, in degrees from 0 to 180.
export type RingSweep = { right: number; left: number }

const HALF_TURN = 180

/**
 * A ring's arc as two half turns, since React Native draws no arcs: the right half fills from
 * the top down to the foot, then the left half from the foot back up to the top. `fraction` runs
 * from 0 to 1, and anything past either end is held to it.
 */
export const ringSweepOf = (fraction: number): RingSweep => {
  const degrees = Math.min(1, Math.max(0, fraction)) * 2 * HALF_TURN
  return { right: Math.min(HALF_TURN, degrees), left: Math.max(0, degrees - HALF_TURN) }
}
