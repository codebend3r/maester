import { useMutation } from '@tanstack/react-query'
import { sendPasswordReset } from '@/lib/session'
import { useConfirmUrl } from '@/lib/useConfirmUrl'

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
