import {
  ITEM_TYPES,
  type Marker,
  type MediaItem,
  asksServerForNext,
  episodeTag,
  joinedOrNull,
  mediaLabel,
  sessionOf,
} from '@raven/core'
import { useUpNextCountdown } from '@raven/ui/settings'
import { isAtCreditsOf } from '@raven/ui/warmUp'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef } from 'react'

import { useNavigation } from '@/navigation/navigation'
import { SCREEN_KINDS } from '@/navigation/screens'
import type { Playhead } from '@/player/playhead'
import { useVegaWarmUp } from '@/player/warmUp'
import { queries } from '@/queries/queries'

// What stands between a show's name, its episode's place and the episode's own.
const SEPARATOR = ' · '

// "The Lighthouse · S01 · E02 · High Water", or a film's own label: what plays next, as its card names it.
export const upNextTitleOf = (media: MediaItem): string => {
  const { item } = media
  if (item === null || item.type !== ITEM_TYPES.episode) return mediaLabel(media)
  const parts = [item.show?.title ?? null, episodeTag(item), item.title]
  return joinedOrNull({ parts, separator: SEPARATOR }) ?? mediaLabel(media)
}

type UseUpNextProps = {
  media: MediaItem
  playhead: Playhead
  // The file's credits; without them the card shows over the video's last seconds.
  credits: Marker | null
  // Whether the video has played to its end.
  hasEnded: boolean
}

// The card that offers what plays next, and its two answers.
export type UpNextCard = {
  title: string
  // Whole seconds until it plays by itself; null while it waits for a press.
  secondsLeft: number | null
  hasSceneAfter: boolean
  playNow: () => void
  // Puts the card away for this video, which plays on to its end.
  dismiss: () => void
}

/**
 * What plays after `media`: an episode's next in its show, as the server names it. From the
 * credits on it is readied on the server, so it starts at once, and its card is offered from
 * there or the video's last seconds, by the viewer's Countdown. With Autoplay on, the player
 * moves on to it in place as the countdown runs out, or as the video ends after the card was put
 * away, so Back still leads to the page it was opened from; with Autoplay off it waits for a
 * press. Answers the card to draw, null for none.
 */
export const useUpNext = ({
  media,
  playhead,
  credits,
  hasEnded,
}: UseUpNextProps): UpNextCard | null => {
  const session = sessionOf(media)
  const next =
    useQuery({
      ...queries.nextInSessionQuery({ id: media.id, session }),
      enabled: asksServerForNext(session),
    }).data ?? null
  const isAtCredits = isAtCreditsOf({ ...playhead, credits })
  useVegaWarmUp({ media: isAtCredits ? next : null })

  const replace = useNavigation((state) => state.replace)
  const hasLeft = useRef(false)
  const playNow = () => {
    // The countdown runs out as the video ends, and the player moves on only once.
    if (next === null || hasLeft.current) return
    hasLeft.current = true
    replace({ kind: SCREEN_KINDS.player, media: next })
  }
  const { isOffered, secondsLeft, hasSceneAfter, shouldPlayItself, dismiss } = useUpNextCountdown({
    ...playhead,
    credits,
    hasNext: next !== null,
    canPlayItself: next !== null,
    onDue: playNow,
  })
  const moveOn = useEffectEvent(playNow)
  useEffect(() => {
    if (hasEnded && shouldPlayItself) moveOn()
  }, [hasEnded, shouldPlayItself])

  if (next === null || !isOffered) return null
  return { title: upNextTitleOf(next), secondsLeft, hasSceneAfter, playNow, dismiss }
}
