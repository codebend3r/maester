// A fraction, 0 to 1, as a whole percentage, held inside 0 to 100.
export const percentOf = (fraction: number): number =>
  Math.round(Math.min(1, Math.max(0, fraction)) * 100)
