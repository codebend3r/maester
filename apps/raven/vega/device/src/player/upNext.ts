import { type MediaItem, asksServerForNext, sessionOf } from '@raven/core'
import { isAtCreditsOf } from '@raven/ui/warmUp'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'

import { useNavigation } from '@/navigation/navigation'
import { SCREEN_KINDS } from '@/navigation/screens'
import { useVegaWarmUp } from '@/player/warmUp'
import { queries } from '@/queries/queries'

// Where the video stands: its time, and its length once known (null before).
export type Playhead = { time: number; duration: number | null }

type UseUpNextProps = {
  media: MediaItem
  playhead: Playhead
  // Whether the video has played to its end.
  hasEnded: boolean
}

/**
 * What plays after `media`: an episode's next in its show, as the server names it. From the
 * credits on it is readied on the server, so it starts at once, and once the video ends the
 * player moves on to it in place, so Back still leads to the page it was opened from.
 */
export const useUpNext = ({ media, playhead, hasEnded }: UseUpNextProps): void => {
  const session = sessionOf(media)
  const next =
    useQuery({
      ...queries.nextInSessionQuery({ id: media.id, session }),
      enabled: asksServerForNext(session),
    }).data ?? null
  const credits = useQuery(queries.markersQuery(media.id)).data?.credits ?? null
  const isAtCredits = isAtCreditsOf({ ...playhead, credits })
  useVegaWarmUp({ media: isAtCredits ? next : null })

  const replace = useNavigation((state) => state.replace)
  useEffect(() => {
    if (hasEnded && next !== null) replace({ kind: SCREEN_KINDS.player, media: next })
  }, [hasEnded, next, replace])
}
