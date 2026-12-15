import type { RefObject } from 'react'
import { useHostServices, useProgressReport } from '@raven/ui/headless'
import type { VideoState } from '@raven/ui/headless'
import { watchPageHide } from '@raven/ui'

type UseWatchProgressProps = {
  state: VideoState
  position: RefObject<number>
  duration: number | null
  // The audio track playing, which each save names for the admin's Streams page.
  audio: number | null
}

// Progress follows engine state, not a particular engine's DOM events.
export const useWatchProgress = ({
  state,
  position,
  duration,
  audio,
}: UseWatchProgressProps): void => {
  const progress = useHostServices((services) => services.progress)
  const resumeAt = useHostServices((services) => services.title.resumeAt)
  useProgressReport({
    state,
    position,
    duration,
    audio,
    resumeAt,
    progress,
    watchHide: watchPageHide,
  })
}
