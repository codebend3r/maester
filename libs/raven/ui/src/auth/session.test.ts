import { describe, expect, it } from 'bun:test'
import { REFRESH_OUTCOMES } from '@raven/core'
import {
  AuthApiError,
  type AuthError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  type Session,
} from '@supabase/supabase-js'
import type { AuthClient } from '@/auth/authClient'
import { endSession, refreshSession } from '@/auth/session'

type RefreshResult = Awaited<ReturnType<AuthClient['refreshSession']>>

type SignOut = AuthClient['signOut']

const SIGN_OUT_SCOPES = { global: 'global', local: 'local' } as const

const sessionWith = (accessToken: string): Session => ({
  access_token: accessToken,
  refresh_token: 'refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: 'u1',
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-10-18T00:00:00Z',
  },
})

const refusedRefresh = (error: AuthError): RefreshResult => ({
  data: { user: null, session: null },
  error,
})

const refreshing = (answer: () => Promise<RefreshResult>) => ({ refreshSession: answer })

describe('refreshSession', () => {
  it('hands back the new token once Supabase renews the session', async () => {
    const session = sessionWith('renewed')
    const client = refreshing(async () => ({ data: { user: session.user, session }, error: null }))

    expect(await refreshSession({ client })).toEqual({
      kind: REFRESH_OUTCOMES.refreshed,
      accessToken: 'renewed',
    })
  })

  it('says the session was rejected when Supabase refuses the refresh token', async () => {
    const client = refreshing(async () =>
      refusedRefresh(new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found')),
    )

    expect(await refreshSession({ client })).toEqual({ kind: REFRESH_OUTCOMES.rejected })
  })

  it('says the session was rejected when Supabase holds no session at all', async () => {
    const client = refreshing(async () => refusedRefresh(new AuthSessionMissingError()))

    expect(await refreshSession({ client })).toEqual({ kind: REFRESH_OUTCOMES.rejected })
  })

  it('keeps the session through a rate limit, which is no refusal', async () => {
    const client = refreshing(async () =>
      refusedRefresh(new AuthApiError('Too many requests', 429, 'over_request_rate_limit')),
    )

    expect(await refreshSession({ client })).toEqual({ kind: REFRESH_OUTCOMES.unreachable })
  })

  it('leaves the session alone when Supabase cannot be reached, or no client is built', async () => {
    expect(await refreshSession({ client: null })).toEqual({ kind: REFRESH_OUTCOMES.unreachable })

    const offline = refreshing(async () =>
      refusedRefresh(new AuthRetryableFetchError('Failed to fetch', 0)),
    )
    expect(await refreshSession({ client: offline })).toEqual({
      kind: REFRESH_OUTCOMES.unreachable,
    })

    const throwing = refreshing(async () => {
      throw new Error('network down')
    })
    expect(await refreshSession({ client: throwing })).toEqual({
      kind: REFRESH_OUTCOMES.unreachable,
    })
  })
})

type SigningOutProps = { shouldFailGlobal: boolean }

// A client whose sign out records each scope it was asked for, failing the global one when told.
const signingOut = ({ shouldFailGlobal }: SigningOutProps) => {
  const scopes: string[] = []
  const signOut: SignOut = async (options) => {
    const scope = options?.scope ?? SIGN_OUT_SCOPES.global
    scopes.push(scope)
    return {
      error:
        shouldFailGlobal && scope === SIGN_OUT_SCOPES.global
          ? new AuthRetryableFetchError('offline', 0)
          : null,
    }
  }
  return { client: { signOut }, scopes }
}

describe('endSession', () => {
  it('signs out of Supabase once when it answers', async () => {
    const { client, scopes } = signingOut({ shouldFailGlobal: false })

    await endSession({ client })

    expect(scopes).toEqual([SIGN_OUT_SCOPES.global])
  })

  it('ends the local session when Supabase cannot be reached to end its own', async () => {
    const { client, scopes } = signingOut({ shouldFailGlobal: true })

    await endSession({ client })

    expect(scopes).toEqual([SIGN_OUT_SCOPES.global, SIGN_OUT_SCOPES.local])
  })

  it('does nothing while no client is built', async () => {
    expect(await endSession({ client: null })).toBeUndefined()
  })
})
