import { useState } from 'react'
import { ViewportImage } from '@/components/ViewportImage/ViewportImage'
import type { api } from '@/lib/api'

type TmdbImageProps = {
  sources: ReturnType<typeof api.tmdbPosterSources>
  // How wide the container shows it, so the browser picks the width that needs.
  sizes: string
  className?: string
}

/**
 * One of TMDB's pictures of a title no library holds, through the server's image cache. A server
 * too old to keep the width the browser picked refuses it, and the picture is asked for at its own
 * width instead.
 */
export const TmdbImage = ({ sources: { src, srcSet }, sizes, className }: TmdbImageProps) => {
  const [refused, setRefused] = useState<string | null>(null)
  const widths = refused === srcSet ? {} : { srcSet, sizes }
  return (
    <ViewportImage
      src={src}
      {...widths}
      alt=""
      className={className}
      onError={() => setRefused(srcSet)}
    />
  )
}
