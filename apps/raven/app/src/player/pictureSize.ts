// A picture's size as it is shown, either side null or 0 while it is not known.
export type PictureSize = { width: number | null; height: number | null }

type KnownSize = { width: number; height: number }

export const isSizeKnown = (size: PictureSize): size is KnownSize => !!size.width && !!size.height

// Whether a picture or a window stands taller than it is wide; one whose size is not known does not.
export const isUprightShape = ({ width, height }: PictureSize): boolean =>
  (height ?? 0) > (width ?? 0)
