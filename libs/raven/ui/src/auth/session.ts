import { REFRESH_OUTCOMES, type RefreshOutcome } from '@raven/core'
import { HTTP_STATUSES } from '@shared/http'
import type { AuthClient } from '@/auth/authClient'

const SIGN_OUT_SCOPES = { local: 'local' } as const

/**
 * Supabase answered and refused the refresh token, as opposed to failing to answer. Its error
 * classes load with its client, which is built before any refresh can run.
 */
const isRefusedRefresh = async (error: unknown): Promise<boolean> => {
  const { AuthApiError, isAuthSessionMissingError } = await import('@supabase/supabase-js')
  return (
    isAuthSessionMissingError(error) ||
    (error instanceof AuthApiError &&
      error.status >= HTTP_STATUSES.badRequest &&
      error.status < HTTP_STATUSES.internalServerError &&
      error.status !== HTTP_STATUSES.tooManyRequests)
  )
}

type RefreshSessionProps = { client: Pick<AuthClient, 'refreshSession'> | null }

// Asks Supabase for a new access token, and says whether it came, was refused or went unanswered.
export const refreshSession = async ({ client }: RefreshSessionProps): Promise<RefreshOutcome> => {
  if (client === null) return { kind: REFRESH_OUTCOMES.unreachable }
  try {
    const { data, error } = await client.refreshSession()
    if (data.session !== null) {
      return { kind: REFRESH_OUTCOMES.refreshed, accessToken: data.session.access_token }
    }
    return (await isRefusedRefresh(error))
      ? { kind: REFRESH_OUTCOMES.rejected }
      : { kind: REFRESH_OUTCOMES.unreachable }
  } catch {
    return { kind: REFRESH_OUTCOMES.unreachable }
  }
}

type EndSessionProps = { client: Pick<AuthClient, 'signOut'> | null }

/**
 * Ends the session, cookie and all. When Supabase cannot be reached its sign out keeps the
 * session, so the local one is ended instead.
 */
export const endSession = async ({ client }: EndSessionProps): Promise<void> => {
  if (client === null) return
  const { error } = await client.signOut()
  if (error) await client.signOut({ scope: SIGN_OUT_SCOPES.local })
}
