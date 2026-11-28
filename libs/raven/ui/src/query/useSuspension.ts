import { type SuspensionContact, isSuspendedAnswer, suspensionContactOf } from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import type { RavenQueries } from '@/query/ravenQueries'

type UseSuspensionProps = {
  queries: RavenQueries
  /** The signed-in account's id; null while no one is signed in. */
  userId: string | null
}

/** Whether the signed-in account is suspended, and the address its banner names. */
export type Suspension = { isSuspended: boolean; contact: SuspensionContact }

/**
 * Whether the signed-in account is suspended, by what `/api/me` answers, and whom it writes to,
 * by what `/api/auth/config` names: what every app reads to lay the suspension banner over its
 * screens. Not suspended until `/api/me` has answered; the default address until the config has,
 * which is asked for only once the account is suspended.
 */
export const useSuspension = ({ queries, userId }: UseSuspensionProps): Suspension => {
  const account = useQuery(queries.accountQuery(userId))
  const isSuspended = isSuspendedAnswer({ account: account.data, error: account.error })
  const config = useQuery({ ...queries.authConfigQuery, enabled: isSuspended })
  return { isSuspended, contact: suspensionContactOf({ config: config.data }) }
}
