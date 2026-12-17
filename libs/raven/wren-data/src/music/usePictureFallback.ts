import { useState } from 'react'

type UsePictureFallbackProps<Picture> = {
  // The server's picture, or null while it has none.
  picture: Picture | null
  // The picture drawn in its place should it not load; null for none.
  fallback: Picture | null
  // A picture's address, which is what fails to load.
  addressOf: (picture: Picture) => string
}

/**
 * The picture to draw, or null when there is none or nothing would load, so what stands in for
 * it shows instead of a broken image. `onError` is the image's: the picture that failed gives
 * way to its fallback, as an album's large cover does to its standard one on a server too old
 * to scale it, and the fallback to nothing. An address is tried once, so nothing loops; a new
 * address is tried afresh.
 */
export const usePictureFallback = <Picture>({
  picture,
  fallback,
  addressOf,
}: UsePictureFallbackProps<Picture>) => {
  const [failed, setFailed] = useState<readonly string[]>([])
  const shown =
    [picture, fallback].find(
      (candidate) => candidate !== null && !failed.includes(addressOf(candidate)),
    ) ?? null
  return {
    picture: shown,
    onError: () => {
      if (shown !== null) setFailed((current) => [...current, addressOf(shown)])
    },
  }
}
