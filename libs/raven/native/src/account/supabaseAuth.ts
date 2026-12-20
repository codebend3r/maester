import {
  HTTP_METHODS,
  AUTH_CONFIG_STATES,
  AUTH_HEADERS,
  AUTH_PATHS,
  type AuthConfig,
  type Infer,
  RECOVER_PATH,
  RESET_NOTICES,
  type ResetOutcome,
  isAuthConfig,
  isNumber,
  isString,
  object,
  optional,
  resetOutcomeOf,
} from '@raven/core'
import { CONTENT_TYPES, HEADERS } from '@shared/http'

const GRANT_TYPES = { password: 'password', refresh: 'refresh_token' } as const

const TOKEN_PATH = '/auth/v1/token'

const GRANT_PARAM = 'grant_type'

const MS_PER_SECOND = 1000

const isTokenAnswer = object({
  access_token: isString,
  refresh_token: isString,
  expires_in: isNumber,
  user: object({ id: isString }),
})

// Supabase Auth's refusal: its words, and the code naming what was refused.
const isErrorAnswer = object({ msg: isString, error_code: optional(isString) })

export const isAccountSession = object({
  accessToken: isString,
  refreshToken: isString,
  expiresAt: isNumber,
  userId: isString,
  email: isString,
})

// What the app keeps of a Supabase session: the two tokens, when the access one ends, and who.
export type AccountSession = Infer<typeof isAccountSession>

type AccountSessionOfProps = Omit<AccountSession, 'expiresAt'> & {
  // How long the access token lasts, in seconds, as Supabase Auth says it.
  expiresIn: number
  now: number
}

// A session Supabase Auth made, as this device keeps one: its access token dated from `now`.
export const accountSessionOf = ({
  accessToken,
  refreshToken,
  expiresIn,
  userId,
  email,
  now,
}: AccountSessionOfProps): AccountSession => ({
  accessToken,
  refreshToken,
  expiresAt: now + expiresIn * MS_PER_SECOND,
  userId,
  email,
})

export const AUTH_OUTCOMES = {
  ok: 'ok',
  refused: 'refused',
  unreachable: 'unreachable',
} as const

export type AuthOutcome =
  | { kind: typeof AUTH_OUTCOMES.ok; session: AccountSession }
  | { kind: typeof AUTH_OUTCOMES.refused; message: string; code: string | null }
  | { kind: typeof AUTH_OUTCOMES.unreachable }

export { LINK_SITES, type LinkSite } from '@raven/ui/headless'

type SupabaseConfig = {
  supabaseUrl: string
  publishableKey: string
}

type ReadAuthConfigProps = {
  origin: string
}

// The Raven server's public sign-in settings, the same ones the web reads; null for an answer that is none.
export const readAuthConfig = async ({
  origin,
}: ReadAuthConfigProps): Promise<AuthConfig | null> => {
  const response = await fetch(`${origin}${AUTH_PATHS.config}`, {
    headers: { [HEADERS.accept]: CONTENT_TYPES.json },
  })
  const body: unknown = await response.json()
  return isAuthConfig(body) ? body : null
}

// The server's Supabase project, or null when its accounts are not ready.
const readSupabaseConfig = async ({
  origin,
}: ReadAuthConfigProps): Promise<SupabaseConfig | null> => {
  const config = await readAuthConfig({ origin })
  if (config === null || config.state !== AUTH_CONFIG_STATES.ready) return null
  return { supabaseUrl: config.supabaseUrl, publishableKey: config.publishableKey }
}

type RequestTokenProps = {
  origin: string
  grant: (typeof GRANT_TYPES)[keyof typeof GRANT_TYPES]
  body: Record<string, string>
  email: string
}

const requestToken = async ({
  origin,
  grant,
  body,
  email,
}: RequestTokenProps): Promise<AuthOutcome> => {
  try {
    const config = await readSupabaseConfig({ origin })
    if (config === null) return { kind: AUTH_OUTCOMES.unreachable }
    const response = await fetch(`${config.supabaseUrl}${TOKEN_PATH}?${GRANT_PARAM}=${grant}`, {
      method: HTTP_METHODS.post,
      headers: {
        [HEADERS.accept]: CONTENT_TYPES.json,
        [HEADERS.contentType]: CONTENT_TYPES.json,
        [AUTH_HEADERS.apiKey]: config.publishableKey,
      },
      body: JSON.stringify(body),
    })
    const answer: unknown = await response.json()
    if (response.ok && isTokenAnswer(answer)) {
      return {
        kind: AUTH_OUTCOMES.ok,
        session: accountSessionOf({
          accessToken: answer.access_token,
          refreshToken: answer.refresh_token,
          expiresIn: answer.expires_in,
          userId: answer.user.id,
          email,
          now: Date.now(),
        }),
      }
    }
    // A 5xx is Supabase being down, not a refusal of this account.
    if (response.status >= 500) return { kind: AUTH_OUTCOMES.unreachable }
    if (!isErrorAnswer(answer)) {
      return { kind: AUTH_OUTCOMES.refused, message: response.statusText, code: null }
    }
    return { kind: AUTH_OUTCOMES.refused, message: answer.msg, code: answer.error_code ?? null }
  } catch {
    return { kind: AUTH_OUTCOMES.unreachable }
  }
}

type SignInWithPasswordProps = {
  origin: string
  email: string
  password: string
}

export const signInWithPassword = ({
  origin,
  email,
  password,
}: SignInWithPasswordProps): Promise<AuthOutcome> =>
  requestToken({ origin, grant: GRANT_TYPES.password, body: { email, password }, email })

type RefreshSessionProps = {
  origin: string
  session: AccountSession
}

export const refreshSession = ({ origin, session }: RefreshSessionProps): Promise<AuthOutcome> =>
  requestToken({
    origin,
    grant: GRANT_TYPES.refresh,
    body: { refresh_token: session.refreshToken },
    email: session.email,
  })

type RequestPasswordResetProps = {
  origin: string
  email: string
}

/**
 * Asks Supabase Auth to email `email` a link to choose a new password, which opens Raven's web
 * app. No session is needed, so sign-in asks before anyone is signed in and the owner asks for a
 * member. It never rejects: nothing answering is `unreachable`.
 */
export const requestPasswordReset = async ({
  origin,
  email,
}: RequestPasswordResetProps): Promise<ResetOutcome> => {
  try {
    const config = await readSupabaseConfig({ origin })
    if (config === null) return RESET_NOTICES.unreachable
    const response = await fetch(`${config.supabaseUrl}${RECOVER_PATH}`, {
      method: HTTP_METHODS.post,
      headers: {
        [HEADERS.accept]: CONTENT_TYPES.json,
        [HEADERS.contentType]: CONTENT_TYPES.json,
        [AUTH_HEADERS.apiKey]: config.publishableKey,
      },
      body: JSON.stringify({ email }),
    })
    return resetOutcomeOf({ status: response.status })
  } catch {
    return RESET_NOTICES.unreachable
  }
}
