import { RESET_NOTICES, type ResetOutcome, resetOutcomeOf } from '@raven/core'
import { endSession } from '@raven/ui/auth'
import type { QueryClient } from '@tanstack/react-query'
import type { AuthClient } from '@/lib/authClient'
import { clearAccountState } from '@/lib/clearAccountState'
import { useAuthSession } from '@/stores/authSession'
import { useBrowserDownloads } from '@/stores/browserDownloads'

const RESEND_TYPES = { signup: 'signup' } as const

/**
 * Runs `call` with the session's auth client and throws the error Supabase
 * answers with, which it returns rather than throws. Every form keeps its
 * submit off until the client is built, so the first throw is a backstop.
 */
export const callAuth = async <T extends { error: Error | null }>(
  call: (client: AuthClient) => Promise<T>,
): Promise<T> => {
  const client = useAuthSession.getState().client
  if (client === null) throw new Error('Accounts are not ready yet')
  const result = await call(client)
  if (result.error) throw result.error
  return result
}

type ResendConfirmationProps = { email: string }

// Sends the email that confirms a new account's address again.
export const resendConfirmation = ({ email }: ResendConfirmationProps) =>
  callAuth((client) => client.resend({ type: RESEND_TYPES.signup, email }))

type SendPasswordResetProps = { email: string; redirectTo: string }

/**
 * Emails `email` the link to choose a new password for the owner, who already knows the account
 * is there: unlike Forgot password's page, being out of reach is said as it is. It never rejects.
 */
export const sendPasswordReset = async ({
  email,
  redirectTo,
}: SendPasswordResetProps): Promise<ResetOutcome> => {
  const client = useAuthSession.getState().client
  if (client === null) return RESET_NOTICES.unreachable
  try {
    const { error } = await client.resetPasswordForEmail(email, { redirectTo })
    return error === null ? RESET_NOTICES.sent : resetOutcomeOf({ status: error.status ?? null })
  } catch {
    return RESET_NOTICES.unreachable
  }
}

type SignOutProps = { queryClient: QueryClient }

/**
 * Ends the session, cookie and all, and empties what it left behind. The browser's downloads
 * forget the account, which hides them and keeps their files for when it signs in again.
 */
export const signOut = async ({ queryClient }: SignOutProps): Promise<void> => {
  useBrowserDownloads.getState().forget()
  await endSession({ client: useAuthSession.getState().client })
  await clearAccountState({ queryClient })
}
