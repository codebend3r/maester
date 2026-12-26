import { useStreamingPeople } from '@raven/ui/headless'
import { useCanManage } from '@/lib/management'
import { ravenQueries } from '@/lib/queries'
import { useServerReach } from '@/stores/serverReach'

/**
 * How many people are streaming, for whoever may manage while the server is
 * in reach; none for anyone else, whose page never asks.
 */
export const usePeopleStreaming = (): number => {
  const canManage = useCanManage()
  const isOffline = useServerReach((state) => state.isOffline)
  return useStreamingPeople({ queries: ravenQueries, canAsk: canManage && !isOffline })
}
