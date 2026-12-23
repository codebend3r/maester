import { useCallback, useSyncExternalStore } from 'react'

// The event a media query's answer changing arrives as.
const MEDIA_QUERY_EVENTS = { change: 'change' } as const

// Whether the window matches a media query, following it as the window changes.
export const useMediaQuery = (query: string): boolean => {
  const follow = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener(MEDIA_QUERY_EVENTS.change, onChange)
      return () => list.removeEventListener(MEDIA_QUERY_EVENTS.change, onChange)
    },
    [query],
  )
  return useSyncExternalStore(follow, () => window.matchMedia(query).matches)
}
