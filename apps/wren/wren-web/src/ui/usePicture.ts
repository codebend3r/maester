import { usePictureFallback } from '@raven/wren-data'
import type { Cover } from '@/music/useCovers'

type UsePictureProps = {
  // The server's picture, or null while it has none.
  picture: Cover | null
  // The picture drawn in its place should it not load.
  fallback?: Cover | null
}

const addressOf = ({ src }: Cover): string => src

/**
 * A picture to draw, or null when there is none or it would not load, so what stands in for it
 * shows instead of a broken image. `onError` is the `<img>`'s: a picture with a fallback gives
 * way to it once, and a new address is tried afresh.
 */
export const usePicture = ({ picture, fallback = null }: UsePictureProps) => {
  const { picture: shown, onError } = usePictureFallback({ picture, fallback, addressOf })
  return { src: shown?.src ?? null, onError }
}
