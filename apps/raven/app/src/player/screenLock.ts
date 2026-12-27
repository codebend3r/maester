import { type PictureSize, isUprightShape } from '@/player/pictureSize'

// How a screen may be locked, as the navigator's own option names it.
export const SCREEN_ORIENTATIONS = { upright: 'portrait', sideways: 'landscape' } as const

export type ScreenOrientation = (typeof SCREEN_ORIENTATIONS)[keyof typeof SCREEN_ORIENTATIONS]

// The way a screen is held for a picture: upright for one taller than it is wide, else sideways, as most are.
export const screenOrientationOf = (size: PictureSize): ScreenOrientation =>
  isUprightShape(size) ? SCREEN_ORIENTATIONS.upright : SCREEN_ORIENTATIONS.sideways
