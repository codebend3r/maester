import type { AuthError } from '@supabase/supabase-js'
import {
  AUTH_CONFIG_STATES,
  AUTH_ERROR_CODES,
  AUTH_ROUTES,
  RESET_NOTICES,
  type ResetOutcome,
  SIGN_IN_ERRORS,
  type SignInError,
  resetOutcomeOf,
} from '@raven/core'
import { queries } from '@/lib/queries'
import { queryClient } from '@/lib/queryClient'
import { useAuthSession } from '@/stores/authSession'

const UNREACHABLE = { kind: SIGN_IN_ERRORS.unreachable } as const

/**
 * Supabase's answer to a failed sign-in, as the error Wren says, in the apps' kinds. Their `full`
 * and `notAdded` are of their server list, which the web has none of, so it never says them.
 */
const failureOf = async (error: AuthError): Promise<SignInError> => {
  if (error.code === AUTH_ERROR_CODES.invalidCredentials) {
    return { kind: SIGN_IN_ERRORS.badCredentials }
  }
  // Its error classes load with its client, which answered before this runs.
  const { isAuthRetryableFetchError } = await import('@supabase/supabase-js')
  return isAuthRetryableFetchError(error)
    ? UNREACHABLE
    : { kind: SIGN_IN_ERRORS.refused, message: error.message }
}

/**
 * The auth client and Raven's web address, asked for through the server's config: read again
 * when the last read failed, so a sign-in pressed once Raven is back in reach goes through. Null
 * when Raven or its accounts cannot be reached.
 */
const authAccess = async () => {
  const config = await queryClient.fetchQuery(queries.authConfigQuery).catch(() => null)
  if (config === null || config.state !== AUTH_CONFIG_STATES.ready) return null
  const client = await useAuthSession.getState().start({ config })
  return client === null ? null : { client, webUrl: config.webUrl }
}

type SignInProps = { email: string; password: string }

// Signs the raven account in with its email and password; null once in, else why it failed.
export const signIn = async ({ email, password }: SignInProps): Promise<SignInError | null> => {
  try {
    const access = await authAccess()
    if (access === null) return UNREACHABLE
    const { data, error } = await access.client.signInWithPassword({ email, password })
    if (error !== null) return await failureOf(error)
    useAuthSession.getState().take(data.session)
    return null
  } catch {
    return UNREACHABLE
  }
}

type RequestPasswordResetProps = { email: string }

/**
 * Asks Supabase Auth to email `email` a link to choose a new password. The link opens Raven's
 * web app, which has the page that sets it; Wren has none. It never rejects: nothing answering is
 * `unreachable`.
 */
export const requestPasswordReset = async ({
  email,
}: RequestPasswordResetProps): Promise<ResetOutcome> => {
  try {
    const access = await authAccess()
    if (access === null) return RESET_NOTICES.unreachable
    const { error } = await access.client.resetPasswordForEmail(email, {
      redirectTo: `${access.webUrl}${AUTH_ROUTES.confirm}`,
    })
    return error === null ? RESET_NOTICES.sent : resetOutcomeOf({ status: error.status ?? null })
  } catch {
    return RESET_NOTICES.unreachable
  }
}
