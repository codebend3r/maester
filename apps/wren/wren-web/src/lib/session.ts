import { endSession } from '@raven/ui/auth'
import type { QueryClient } from '@tanstack/react-query'
import { clearAccountState } from '@/lib/clearAccountState'
import { useAuthSession } from '@/stores/authSession'

type SignOutProps = { queryClient: QueryClient }

// Ends the session, cookie and all, and empties what the account left behind: its answers and its queue.
export const signOut = async ({ queryClient }: SignOutProps): Promise<void> => {
  await endSession({ client: useAuthSession.getState().client })
  await clearAccountState({ queryClient })
}
