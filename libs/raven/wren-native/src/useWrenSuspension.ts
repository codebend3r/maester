import { type Suspension, useSuspension } from '@raven/ui/headless'

import { useWrenAccount } from '@/session'
import type { WrenSession } from '@/useWren'

type UseWrenSuspensionProps = { session: WrenSession }

/**
 * Whether the account signed in to Wren on `session`'s server is suspended, by raven's own
 * answer, and the address that server names for it to write to: what the phone and the TV read
 * to lay the suspension banner over every screen. Not suspended with no one signed in.
 */
export const useWrenSuspension = ({ session }: UseWrenSuspensionProps): Suspension => {
  const userId = useWrenAccount((state) => state.session?.userId ?? null)
  return useSuspension({ queries: session.queries, userId })
}
