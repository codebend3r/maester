import type { Marker } from '@raven/core'
import { useEffect, useEffectEvent, useRef } from 'react'
import { warmWatch } from '@/lib/warmUp'
import { useWatchReplace } from '@/player/useWatchReplace'
import { isAtCreditsOf, useHostServices, useUpNextCountdown, useWarmUp } from '@raven/ui/headless'

type UseUpNextProps = {
  hasEnded: boolean
  // The video plays again when it ends, so nothing is offered or played after it but by hand.
  isRepeating: boolean
  time: number
  duration: number | null
  // The file's credits; without them the countdown runs over the video's last seconds.
  credits: Marker | null
  seek: (time: number) => void
}

/**
 * What plays next, the card that offers it from the credits on, the
 * countdown to it, and `playNext` to play it now. The card shows from the
 * countdown's start until Watch credits dismisses it for this title. With
 * autoplay on, the countdown runs the viewer's `autoplayCountdownSeconds`
 * and what is next replaces the current watch entry when it runs out, or
 * when the video ends after Watch credits. With autoplay off, or for the
 * next season after a season played on its own, it waits for a click.
 * Once the card is dismissed, credits with a scene after them offer
 * `skipCredits` to that scene. While the video repeats there is no card and no
 * countdown, and only `playNext` moves on.
 */
export const useUpNext = ({
  hasEnded,
  isRepeating,
  time,
  duration,
  credits,
  seek,
}: UseUpNextProps) => {
  const replace = useWatchReplace()
  const next = useHostServices((services) => services.title.next)
  // From the credits on, the server's video that plays next is readied, so it starts at once.
  const nextId = next?.mediaId ?? null
  const isAtCredits = isAtCreditsOf({ time, duration, credits })
  useWarmUp({
    target: isAtCredits && !isRepeating && nextId !== null ? { mediaId: nextId, at: null } : null,
    warm: warmWatch,
  })
  const wasEnded = useRef(false)
  const hasLeft = useRef(false)
  const playNext = () => {
    if (!next || hasLeft.current) return
    hasLeft.current = true
    replace(next)
  }
  const {
    isOffered,
    countdown,
    secondsLeft,
    hasSceneAfter,
    autoplay,
    shouldPlayItself,
    isDismissed,
    dismiss,
  } = useUpNextCountdown({
    time,
    duration,
    credits,
    hasNext: next != null && !isRepeating,
    canPlayItself: next !== null && !next.isNextSeason && !isRepeating,
    onDue: playNext,
  })
  const onEnded = useEffectEvent(playNext)
  useEffect(() => {
    if (hasEnded && !wasEnded.current && shouldPlayItself) onEnded()
    wasEnded.current = hasEnded
  }, [hasEnded, shouldPlayItself])
  const isInCredits = credits != null && time >= credits.start && time < credits.end
  return {
    next,
    autoplay,
    playNext,
    countdown,
    secondsLeft,
    isCardShown: isOffered,
    hasSceneAfter,
    dismiss,
    // To the scene after the credits, once Watch credits put the card away; null otherwise.
    skipCredits:
      isDismissed && hasSceneAfter && isInCredits && credits != null
        ? () => seek(credits.end)
        : null,
  }
}
