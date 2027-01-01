import { useState } from 'react'
import { ViewportImage } from '@/components/ViewportImage/ViewportImage'
import type { api } from '@/lib/api'

type TmdbImageProps = {
  sources: ReturnType<typeof api.tmdbPosterSources>
  // How wide the container shows it, so the browser picks the width that needs.
  sizes: string
  className?: string
  // Hears the picture fail at its own width too, so nothing is left to show.
  onError?: () => void
}

/**
 * One of TMDB's pictures of a title no library holds, through the server's image cache. A server
 * too old to keep the width the browser picked refuses it, and the picture is asked for at its own
 * width instead.
 */
export const TmdbImage = ({
  sources: { src, srcSet },
  sizes,
  className,
  onError,
}: TmdbImageProps) => {
  const [refused, setRefused] = useState<string | null>(null)
  const isRefused = refused === srcSet
  const widths = isRefused ? {} : { srcSet, sizes }
  return (
    <ViewportImage
      src={src}
      {...widths}
      alt=""
      className={className}
      onError={isRefused ? onError : () => setRefused(srcSet)}
    />
  )
}
