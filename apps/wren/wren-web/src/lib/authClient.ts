import type { AuthClient as SupabaseAuth } from '@raven/ui/auth'

/**
 * What Wren asks of Supabase Auth: sign in with a password, email a link to choose a new one,
 * follow the session, renew it, end it.
 */
export type AuthClient = Pick<
  SupabaseAuth,
  | 'signInWithPassword'
  | 'resetPasswordForEmail'
  | 'signOut'
  | 'refreshSession'
  | 'getSession'
  | 'onAuthStateChange'
>
