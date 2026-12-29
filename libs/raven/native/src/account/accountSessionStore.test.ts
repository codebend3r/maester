import { afterEach, describe, expect, it, spyOn } from 'bun:test'

import { accessTokenNow, accountSessionStoreFor } from '@/account/accountSessionStore'
import { AUTH_OUTCOMES, type AuthOutcome } from '@/account/supabaseAuth'
import * as supabaseAuth from '@/account/supabaseAuth'

const sessionOf = (userId: string) => ({
  accessToken: `access-${userId}`,
  refreshToken: `refresh-${userId}`,
  expiresAt: 1,
  userId,
  email: `${userId}@example.com`,
})

const storeWith = (stored: string | null = null) =>
  accountSessionStoreFor({
    storageKey: 'account',
    origin: 'https://raven.example',
    storage: { getItem: async () => stored, setItem: async () => {}, removeItem: async () => {} },
  })

describe('accountSessionStoreFor', () => {
  const refreshSession = spyOn(supabaseAuth, 'refreshSession')

  afterEach(() => {
    refreshSession.mockReset()
  })

  // A store signed in as `a`, with a refresh of it under way for the test to answer.
  const refreshing = () => {
    const asked = Promise.withResolvers<AuthOutcome>()
    refreshSession.mockReturnValue(asked.promise)
    const session = storeWith()
    session.getState().adopt(sessionOf('a'))
    return { session, answer: asked.resolve, refreshed: session.getState().refresh() }
  }

  it('keeps a refreshed session, and answers its token to every call that asked', async () => {
    const { session, answer, refreshed } = refreshing()
    const joined = session.getState().refresh()
    const next = { ...sessionOf('a'), accessToken: 'renewed' }
    answer({ kind: AUTH_OUTCOMES.ok, session: next })
    expect(await Promise.all([refreshed, joined])).toEqual(['renewed', 'renewed'])
    expect(refreshSession).toHaveBeenCalledTimes(1)
    expect(accessTokenNow({ session })).toBe('renewed')
  })

  it('leaves a viewer who signed out meanwhile signed out', async () => {
    const { session, answer, refreshed } = refreshing()
    session.getState().signOut()
    answer({ kind: AUTH_OUTCOMES.ok, session: sessionOf('a') })
    expect(await refreshed).toBeNull()
    expect(session.getState().session).toBeNull()
  })

  it('leaves the next account signed in when the last one is refused', async () => {
    const { session, answer, refreshed } = refreshing()
    session.getState().adopt(sessionOf('b'))
    answer({ kind: AUTH_OUTCOMES.refused, message: 'Invalid Refresh Token', code: null })
    expect(await refreshed).toBeNull()
    expect(accessTokenNow({ session })).toBe('access-b')
  })

  it('signs nobody in from a session it cannot read', async () => {
    const session = storeWith('{"state":{"session":{"accessToken"')
    await session.persist.rehydrate()
    expect(session.getState().session).toBeNull()
  })
})
