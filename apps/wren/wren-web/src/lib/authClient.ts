import type { AuthClient as SupabaseAuth } from '@raven/ui/auth'

/**
 * What Wren asks of Supabase Auth: sign in with a password or a session a phone approved, email a link to choose a new one,
 * follow the session, renew it, end it.
 */
export type AuthClient = Pick<
  SupabaseAuth,
  | 'signInWithPassword'
  | 'setSession'
  | 'resetPasswordForEmail'
  | 'signOut'
  | 'refreshSession'
  | 'getSession'
  | 'onAuthStateChange'
>
