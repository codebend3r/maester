type PictureSize = { width: number; height: number }

type SquareCrop = { originX: number; originY: number; width: number; height: number }

// The largest square in the middle of a picture, on whole pixels, which a profile picture keeps.
export const squareCropOf = ({ width, height }: PictureSize): SquareCrop => {
  const side = Math.min(width, height)
  return {
    originX: Math.floor((width - side) / 2),
    originY: Math.floor((height - side) / 2),
    width: side,
    height: side,
  }
}
