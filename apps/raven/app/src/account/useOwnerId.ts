import { isApprovedOwner } from '@raven/core'
import { useQuery } from '@tanstack/react-query'

import { useAccountSession } from '@/account/session'
import type { AppQueries } from '@/queries/useAppQueries'

type Ownership = {
  ownerId: string | null
  // Whether the server has yet to say, so nobody is told they are not the owner too soon.
  isAsking: boolean
}

// Whether the signed-in account is the approved owner, by `GET /api/me`.
export const useOwnership = ({ queries }: AppQueries): Ownership => {
  const userId = useAccountSession((state) => state.session?.userId ?? null)
  const { data: account, isLoading } = useQuery(queries.accountQuery(userId))
  return { ownerId: isApprovedOwner(account) ? (account?.id ?? null) : null, isAsking: isLoading }
}

/**
 * The signed-in account's id once `GET /api/me` says it is the approved owner, else null: what
 * shows the owner's own controls, Settings' Admin sections and a library card's buttons. The
 * server stays the authority on each call.
 */
export const useOwnerId = (session: AppQueries): string | null => useOwnership(session).ownerId
