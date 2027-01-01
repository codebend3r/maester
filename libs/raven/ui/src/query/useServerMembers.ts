import { AUTH_REFUSALS, type ApiClient, ApiError } from '@raven/core'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { memberStatusEdits } from '@/query/edits'
import { useOptimisticMutation } from '@/query/optimistic'
import { mutationKeys } from '@/query/queryClient'
import type { RavenQueries } from '@/query/ravenQueries'

type StatusRequest = Parameters<ApiClient['setMemberStatus']>[0]

type UseServerMembersProps = {
  api: ApiClient
  queries: RavenQueries
  // The owner who reads them; null until it is known, which reads nothing.
  userId: string | null
}

/**
 * The accounts on one server for its owner, and the change of one account's access. A change
 * moves its row at once, goes back if the server refuses it, and the list is read again once the
 * last change settles. `isRefused` is the server's say-so that the account is not the owner's,
 * which wins over the account's own flag.
 */
export const useServerMembers = ({ api, queries, userId }: UseServerMembersProps) => {
  const queryClient = useQueryClient()
  const query = queries.membersQuery(userId)
  const members = useQuery(query)
  const setStatus = useOptimisticMutation({
    mutationKey: mutationKeys.members,
    mutationFn: (request: StatusRequest) => api.setMemberStatus(request),
    edits: ({ id, change }) =>
      userId === null ? [] : memberStatusEdits({ queries, userId, id, change }),
    settle: () => queryClient.invalidateQueries({ queryKey: query.queryKey }),
  })
  const isRefused =
    members.error instanceof ApiError &&
    (members.error.refusal?.reason ?? null) === AUTH_REFUSALS.notOwner
  return { members, setStatus, isRefused }
}
