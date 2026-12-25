// How long a finger rests on a rail before it takes hold of it, in milliseconds.
export const RAIL_HOLD_MS = 250

type RailMarkAtProps = {
  // How far down the rail the finger is, and how tall the rail stands.
  y: number
  height: number
  // How many marks share its height.
  count: number
}

// Which of a rail's evenly spaced marks lies under a finger; one past either end keeps to the end's.
export const railMarkAt = ({ y, height, count }: RailMarkAtProps): number => {
  if (height <= 0) return 0
  return Math.min(count - 1, Math.max(0, Math.floor((y / height) * count)))
}
