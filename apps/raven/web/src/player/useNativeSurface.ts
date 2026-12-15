import { useEffect, useState } from 'react'

// The root's data attribute `globals.scss` reads (`:root[data-surface='native']`) to let the picture through.
const NATIVE_SURFACE = { key: 'surface', value: 'native' } as const

type UseNativeSurfaceProps = { isWaiting: boolean }

/**
 * The video layer keeps the last frame of the title before this one, and the page covers
 * it only while opaque. So the page lets the picture through once this title has a frame
 * of its own, which a mount per source makes once per title.
 */
export const useNativeSurface = ({ isWaiting }: UseNativeSurfaceProps) => {
  const [hasFrame, setHasFrame] = useState(false)
  if (!hasFrame && !isWaiting) setHasFrame(true)
  useEffect(() => {
    if (!hasFrame) return
    document.documentElement.dataset[NATIVE_SURFACE.key] = NATIVE_SURFACE.value
    return () => {
      delete document.documentElement.dataset[NATIVE_SURFACE.key]
    }
  }, [hasFrame])
}
