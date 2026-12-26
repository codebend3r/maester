import { useStreamingPeople } from '@raven/ui/headless'

import { useOwnerId } from '@/account/useOwnerId'
import { useAppActive } from '@/queries/useAppActive'
import type { AppQueries } from '@/queries/useAppQueries'
import { isServerInReach, useServerReach } from '@/stores/serverReach'

type UsePeopleStreamingProps = {
  session: AppQueries
  // Whether the screen showing the number is the one in front; the menus above the routes always are.
  isInFront?: boolean
}

/**
 * How many people are streaming, for the pill and the badges, asked only for the approved owner,
 * while the server is in reach, the app is in front and so is the screen. Anyone else reads none
 * and asks nothing.
 */
export const usePeopleStreaming = ({
  session,
  isInFront = true,
}: UsePeopleStreamingProps): number => {
  const isOwner = useOwnerId(session) !== null
  const isInReach = useServerReach(isServerInReach)
  const isActive = useAppActive()
  return useStreamingPeople({
    queries: session.queries,
    canAsk: isOwner && isInReach,
    isInFront: isInFront && isActive,
  })
}
