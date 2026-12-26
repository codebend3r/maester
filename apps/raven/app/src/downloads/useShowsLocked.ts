import { useServerUnlock } from '@raven/native'
import { useQuery } from '@tanstack/react-query'

import type { AppQueries } from '@/queries/useAppQueries'

type UseShowsLockedProps = { session: AppQueries }

/**
 * Whether a locked library's downloads may show: this device holds a live unlock, and the server
 * still honours it. The server forgets every unlock as it restarts, which the cookie cannot say,
 * so nothing shows until it has answered; out of its reach the cookie's own expiry decides.
 */
export const useShowsLocked = ({ session }: UseShowsLockedProps): boolean => {
  const hasUnlock = useServerUnlock({ serverId: session.server.id })
  const lock = useQuery({ ...session.queries.lockQuery, enabled: hasUnlock })
  return hasUnlock && (lock.data?.unlocked ?? lock.isError)
}
