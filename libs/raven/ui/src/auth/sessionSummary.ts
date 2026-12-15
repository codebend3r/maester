import type { Session } from '@supabase/supabase-js'
import type { QueryClient } from '@tanstack/react-query'
import { KEY_ROOTS } from '@/query/keys'

export const AUTH_SESSION_STATUSES = { booting: 'booting', ready: 'ready' } as const

export type AuthSessionStatus = (typeof AUTH_SESSION_STATUSES)[keyof typeof AUTH_SESSION_STATUSES]

// The two things an app reads off a Supabase session, so no refresh token reaches a component.
export type SessionSummary = { accessToken: string; userId: string }

export const summaryOf = (session: Session | null): SessionSummary | null =>
  session === null ? null : { accessToken: session.access_token, userId: session.user.id }

type ClearAccountStateProps = { queryClient: QueryClient }

type FollowAccountProps = {
  previous: SessionSummary | null
  next: SessionSummary | null
  queryClient: QueryClient
  // Empties what the account that left behind it: the app's answers and whatever else it keeps.
  clearAccountState: (props: ClearAccountStateProps) => Promise<void>
}

/**
 * What the previous account left behind is dropped whenever the account changes, a sign out in
 * another tab or an expired session included; a renewed token keeps it. A first sign in after
 * nobody was signed in keeps the cache but marks it stale: the server refused what was asked for
 * before, and the account query is keyed by user, so nothing of another account can show. It runs
 * inside Supabase's auth listener, which must not wait on anything, so a refetch that fails is
 * left to the queries that show it.
 */
export const followAccount = ({
  previous,
  next,
  queryClient,
  clearAccountState,
}: FollowAccountProps): void => {
  if ((previous?.userId ?? null) === (next?.userId ?? null)) return
  if (previous !== null) {
    clearAccountState({ queryClient }).catch(() => undefined)
    return
  }
  queryClient
    .invalidateQueries({ predicate: (query) => query.queryKey[0] !== KEY_ROOTS.auth })
    .catch(() => undefined)
}
