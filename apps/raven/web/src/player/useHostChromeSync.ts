import { useEffect, useEffectEvent } from 'react'
import type { PlayRepeat } from '@raven/core'
import type { HostChrome } from '@raven/ui/headless'

type UseHostChromeSyncProps = {
  chrome: HostChrome | null
  isShown: boolean
  repeat: PlayRepeat
}

/**
 * Tells the host when the controls show and hide and what the video does when it ends; once the
 * player goes, that the controls show and that nothing repeats.
 */
export const useHostChromeSync = ({ chrome, isShown, repeat }: UseHostChromeSyncProps): void => {
  const tellHost = useEffectEvent((isVisible: boolean) => {
    if (chrome === null) return
    chrome.shown(isVisible)
  })
  useEffect(() => {
    tellHost(isShown)
  }, [isShown])
  const tellRepeat = useEffectEvent((shown: PlayRepeat | null) => {
    if (chrome === null) return
    chrome.repeat(shown)
  })
  useEffect(() => {
    tellRepeat(repeat)
  }, [repeat])
  // The player going away leaves the host's own chrome as it should be.
  useEffect(
    () => () => {
      tellHost(true)
      tellRepeat(null)
    },
    [],
  )
}
