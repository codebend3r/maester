// What choosing a picture came to.
export const PICTURE_OUTCOMES = {
  chosen: 'chosen',
  cancelled: 'cancelled',
  unreadable: 'unreadable',
} as const

export type PictureChoice =
  | { outcome: typeof PICTURE_OUTCOMES.chosen; avatar: string }
  | { outcome: typeof PICTURE_OUTCOMES.cancelled }
  | { outcome: typeof PICTURE_OUTCOMES.unreadable }

/**
 * Opens the device's own photos and answers the one chosen, cut and made small. Loaded only as
 * it is asked for, so the TV builds, which share this bundle and link neither the picker nor
 * what draws the small one, never load them.
 */
export const choosePicture = async (): Promise<PictureChoice> => {
  const { pickProfilePicture } = await import('@/platform/picturePicker')
  return pickProfilePicture()
}
