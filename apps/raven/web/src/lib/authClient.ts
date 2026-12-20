import type { AuthClient as SupabaseAuth } from '@raven/ui/auth'

export const AUTH_EVENTS = { passwordRecovery: 'PASSWORD_RECOVERY' } as const

export type AuthClient = Pick<
  SupabaseAuth,
  | 'signInWithPassword'
  | 'setSession'
  | 'signUp'
  | 'signOut'
  | 'resend'
  | 'resetPasswordForEmail'
  | 'updateUser'
  | 'verifyOtp'
  | 'refreshSession'
  | 'getSession'
  | 'onAuthStateChange'
>
