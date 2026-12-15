import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { membersQuery, ravenQueries } from '@/lib/queries'
import { sendPasswordReset } from '@/lib/session'
import { useConfirmUrl } from '@/lib/useConfirmUrl'
import { memberStatusEdits, mutationKeys, useOptimisticMutation } from '@raven/ui/headless'

type UseMembersProps = { userId: string }

/**
 * The owner's Send password reset: one account's email at a time, with what the last one came to
 * and for whom.
 */
export const usePasswordReset = () => {
  const redirectTo = useConfirmUrl()
  const reset = useMutation({ mutationFn: sendPasswordReset })
  return {
    send: (email: string) => reset.mutate({ email, redirectTo }),
    isSending: reset.isPending,
    last: reset.data === undefined ? null : { email: reset.variables.email, outcome: reset.data },
  }
}

/**
 * The accounts on this Raven for the owner `userId`, and the change of one
 * account's access. A change moves its row to its new tab at once, goes
 * back if the server refuses it, and the list is read again once the last
 * change settles.
 */
export const useMembers = ({ userId }: UseMembersProps) => {
  const queryClient = useQueryClient()
  const members = useQuery(membersQuery(userId))
  const setStatus = useOptimisticMutation({
    mutationKey: mutationKeys.members,
    mutationFn: (request: Parameters<typeof api.setMemberStatus>[0]) =>
      api.setMemberStatus(request),
    edits: ({ id, change }) => memberStatusEdits({ queries: ravenQueries, userId, id, change }),
    settle: () =>
      queryClient.invalidateQueries({ queryKey: ravenQueries.membersQuery(userId).queryKey }),
  })
  return { members, setStatus }
}
