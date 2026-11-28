import { AVATAR_RULES, isAvatarDataUrl } from '@raven/core'

/** How the picture is drawn: on a 2D canvas, smoothed as well as the browser can when it shrinks. */
const CANVAS = { context: '2d', smoothing: 'high' } as const

type PictureSize = { width: number; height: number }

/** The largest square in the middle of a picture: where it starts and how big a side it has. */
type SquareCrop = { x: number; y: number; side: number }

/** The middle square of a picture `width` by `height`, which a profile picture keeps. */
export const squareCropOf = ({ width, height }: PictureSize): SquareCrop => {
  const side = Math.min(width, height)
  return { x: (width - side) / 2, y: (height - side) / 2, side }
}

/** The file decoded as a picture, or null for one the browser cannot read as one. */
const bitmapOf = async (file: Blob): Promise<ImageBitmap | null> => {
  try {
    return await createImageBitmap(file)
  } catch {
    return null
  }
}

/** `canvas` encoded as the preferred kind, or the fallback where the browser cannot write it. */
const encodedOf = (canvas: HTMLCanvasElement): string => {
  const preferred = canvas.toDataURL(AVATAR_RULES.preferred, AVATAR_RULES.quality)
  // A browser that cannot write the kind asked for answers a PNG instead.
  if (preferred.startsWith(`data:${AVATAR_RULES.preferred}`)) return preferred
  return canvas.toDataURL(AVATAR_RULES.fallback, AVATAR_RULES.quality)
}

/**
 * A chosen file as a profile picture: its middle square drawn at `AVATAR_RULES.size` a side and
 * encoded as a data URL the account's database keeps. Null for a file the browser cannot read
 * as a picture, or one that comes out too large to keep.
 */
export const avatarDataUrlOf = async (file: Blob): Promise<string | null> => {
  const bitmap = await bitmapOf(file)
  if (bitmap === null) return null
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_RULES.size
  canvas.height = AVATAR_RULES.size
  const context = canvas.getContext(CANVAS.context)
  if (context === null) {
    bitmap.close()
    return null
  }
  const { x, y, side } = squareCropOf(bitmap)
  context.imageSmoothingQuality = CANVAS.smoothing
  context.drawImage(bitmap, x, y, side, side, 0, 0, AVATAR_RULES.size, AVATAR_RULES.size)
  bitmap.close()
  const encoded = encodedOf(canvas)
  return isAvatarDataUrl(encoded) ? encoded : null
}
