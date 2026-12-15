import { HTTP_STATUSES, isRecord } from '@shared/http'
import { isString } from '@/schema'

/**
 * The stand-in Supabase Auth the end to end fixtures share: `@raven/server`'s fixture
 * (`src/e2e/fixtureAccounts.ts`) and Raven on the desktop's (`e2e/fixtureAuth.ts`). It mints
 * sessions as Supabase Auth names them, keeps which are live, and answers a password sign in, a
 * refresh and a sign out; each fixture adds its own routes around it.
 */

// Supabase Auth's routes, under the project's address.
export const FIXTURE_AUTH_PATHS = {
  prefix: '/auth/v1/',
  token: '/auth/v1/token',
  user: '/auth/v1/user',
  logout: '/auth/v1/logout',
} as const

export const GRANT_PARAM = 'grant_type'
export const GRANTS = { password: 'password', refresh: 'refresh_token' } as const

// The fields a sign in and a refresh send, as Supabase Auth names them.
export const AUTH_FIELDS = {
  email: 'email',
  password: 'password',
  refreshToken: 'refresh_token',
} as const

// The `error_code` Supabase Auth answers a refused sign in or refresh with.
const AUTH_ERROR_CODES = {
  invalidCredentials: 'invalid_credentials',
  refreshTokenNotFound: 'refresh_token_not_found',
} as const

// What Supabase Auth names in a session and its JWT.
const SESSION_NAMES = {
  audience: 'authenticated',
  tokenType: 'bearer',
  algorithm: 'ES256',
  type: 'JWT',
} as const

const MS_PER_SECOND = 1000
// The URL-safe base64 alphabet a JWT and a token are written in.
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const ASCII_MAX = 127

// An answer as a fixture sends it: its status and its JSON body, null for none.
export type FixtureAuthAnswer = { status: number; body: unknown }

// The one account a fixture signs in.
type FixtureUser = { id: string; email: string; password: string }

// Bytes as unpadded base64url, as a JWT's parts are written.
const base64url = (bytes: Uint8Array): string => {
  const groups = Array.from({ length: Math.ceil(bytes.length / 3) }, (_, index) =>
    bytes.subarray(index * 3, index * 3 + 3),
  )
  return groups
    .map((group) => {
      const [a = 0, b = 0, c = 0] = group
      const word = (a << 16) | (b << 8) | c
      return [18, 12, 6, 0]
        .slice(0, group.length + 1)
        .map((shift) => BASE64URL[(word >> shift) & 63])
        .join('')
    })
    .join('')
}

/**
 * JSON as base64url, for a JWT's header and claims. The fixtures' claims are ASCII, so each
 * character is its own byte; anything else is a fixture bug, not a session to mint.
 */
export const base64urlJson = (value: unknown): string => {
  const text = JSON.stringify(value)
  const codes = Array.from(text, (character) => character.charCodeAt(0))
  if (codes.some((code) => code > ASCII_MAX)) throw new Error('A fixture JWT holds only ASCII')
  return base64url(Uint8Array.from(codes))
}

type FieldOfProps = { body: string | null; name: string }

// A string field of a JSON body, or null for no body, no JSON or no such field.
export const fieldOf = ({ body, name }: FieldOfProps): string | null => {
  try {
    const value: unknown = JSON.parse(body ?? 'null')
    const field = isRecord(value) ? value[name] : null
    return isString(field) ? field : null
  } catch {
    return null
  }
}

const answerOf = (body: unknown): FixtureAuthAnswer => ({ status: HTTP_STATUSES.ok, body })

const MISSING: FixtureAuthAnswer = {
  status: HTTP_STATUSES.notFound,
  body: { message: 'The fixture has no such route.' },
}

// Supabase Auth's refusals of a sign in and of a refresh.
const BAD_CREDENTIALS: FixtureAuthAnswer = {
  status: HTTP_STATUSES.badRequest,
  body: { error_code: AUTH_ERROR_CODES.invalidCredentials, msg: 'Invalid login credentials' },
}

const BAD_REFRESH: FixtureAuthAnswer = {
  status: HTTP_STATUSES.badRequest,
  body: { error_code: AUTH_ERROR_CODES.refreshTokenNotFound, msg: 'Invalid Refresh Token' },
}

// The account as Supabase Auth names its user.
export const authUserOf = ({ id, email }: Pick<FixtureUser, 'id' | 'email'>) => ({
  id,
  aud: SESSION_NAMES.audience,
  email,
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-10-18T00:00:00Z',
})

// A session the stand-in minted: its tokens, when it ends, and Supabase Auth's answer for it.
type MintedSession = {
  access: string
  refresh: string
  // Epoch milliseconds.
  endMs: number
  answer: FixtureAuthAnswer
}

type CreateFixtureSessionsProps = {
  user: FixtureUser
  now: () => number
  // How long an access token lasts; read at each sign in, so a fixture may change it.
  seconds: () => number
  // `node:crypto`'s `randomBytes`, or any source of random bytes.
  randomBytes: (size: number) => Uint8Array
}

// A request's query, as `URLSearchParams` reads it.
type Query = { get: (name: string) => string | null }

type AnswerTokenProps = { query: Query; body: string | null }

// The stand-in's sessions of `user`: minted, checked, rotated and ended as Supabase Auth does.
export const createFixtureSessions = ({
  user,
  now,
  seconds,
  randomBytes,
}: CreateFixtureSessionsProps) => {
  // Access token to the epoch milliseconds it ends.
  let sessions: ReadonlyMap<string, number> = new Map()
  // Refresh token to the access token of its session; a rotation or a sign out removes it.
  let refreshes: ReadonlyMap<string, string> = new Map()
  // Every token ever minted, so a suite can check none of them reached a log.
  let minted: readonly string[] = []

  const randomToken = (size: number): string => base64url(randomBytes(size))

  // Whether a Bearer token is one the stand-in signed in and that has not ended.
  const isLive = (token: string | null): token is string => {
    const end = token === null ? undefined : sessions.get(token)
    return end !== undefined && now() < end
  }

  // A new session of the account's, kept, as Supabase Auth answers a sign in with one.
  const start = (): MintedSession => {
    const lasts = seconds()
    const endMs = now() + lasts * MS_PER_SECOND
    const expiresAt = Math.floor(endMs / MS_PER_SECOND)
    const access = [
      base64urlJson({ alg: SESSION_NAMES.algorithm, typ: SESSION_NAMES.type }),
      base64urlJson({
        sub: user.id,
        aud: SESSION_NAMES.audience,
        exp: expiresAt,
        jti: randomToken(12),
      }),
      randomToken(16),
    ].join('.')
    const refresh = randomToken(12)
    sessions = new Map([...sessions, [access, endMs]])
    refreshes = new Map([...refreshes, [refresh, access]])
    minted = [...minted, access, refresh]
    const answer = answerOf({
      access_token: access,
      token_type: SESSION_NAMES.tokenType,
      expires_in: lasts,
      expires_at: expiresAt,
      refresh_token: refresh,
      user: authUserOf(user),
    })
    return { access, refresh, endMs, answer }
  }

  // `POST /auth/v1/token`: a password sign in, or a refresh that spends its token.
  const answerToken = ({ query, body }: AnswerTokenProps): FixtureAuthAnswer => {
    const grant = query.get(GRANT_PARAM)
    if (grant === GRANTS.password) {
      const isRight =
        fieldOf({ body, name: AUTH_FIELDS.email }) === user.email &&
        fieldOf({ body, name: AUTH_FIELDS.password }) === user.password
      return isRight ? start().answer : BAD_CREDENTIALS
    }
    if (grant !== GRANTS.refresh) return MISSING
    const spent = fieldOf({ body, name: AUTH_FIELDS.refreshToken }) ?? ''
    if (!refreshes.has(spent)) return BAD_REFRESH
    refreshes = new Map([...refreshes].filter(([token]) => token !== spent))
    return start().answer
  }

  // `POST /auth/v1/logout`: the caller's session ends, and its refresh token with it.
  const signOut = (bearer: string | null): FixtureAuthAnswer => {
    sessions = new Map([...sessions].filter(([access]) => access !== bearer))
    refreshes = new Map([...refreshes].filter(([, access]) => access !== bearer))
    return { status: HTTP_STATUSES.noContent, body: null }
  }

  // Forgets every session.
  const reset = (): void => {
    sessions = new Map()
    refreshes = new Map()
  }

  return {
    isLive,
    start,
    answerToken,
    signOut,
    reset,
    // When a live token ends, in epoch milliseconds, or undefined for one never minted.
    endOf: (token: string): number | undefined => sessions.get(token),
    minted: (): readonly string[] => minted,
    randomToken,
  }
}
