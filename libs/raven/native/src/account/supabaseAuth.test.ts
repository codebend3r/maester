import { RESET_NOTICES } from '@raven/core'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import { accountSessionOf, requestPasswordReset } from '@/account/supabaseAuth'
import { fakePasswordResetServer } from '@/test/passwordResetServer'

const ORIGIN = 'https://raven.test'
const EMAIL = 'friend@maester.test'

describe('requestPasswordReset', () => {
  const offline = globalThis.fetch
  const server = fakePasswordResetServer()

  beforeEach(() => {
    server.reset()
    globalThis.fetch = Object.assign(server.fetch, { preconnect: offline.preconnect })
  })

  afterEach(() => {
    globalThis.fetch = offline
  })

  it("asks the server's Supabase project to email the address", async () => {
    expect(await requestPasswordReset({ origin: ORIGIN, email: EMAIL })).toBe(RESET_NOTICES.sent)
    expect(server.asked()).toEqual([EMAIL])
  })

  it('says when it was asked too soon', async () => {
    server.answerWith(429)
    expect(await requestPasswordReset({ origin: ORIGIN, email: EMAIL })).toBe(
      RESET_NOTICES.rateLimited,
    )
  })

  it('reads a refused address as sent, as an address with no account is', async () => {
    server.answerWith(400)
    expect(await requestPasswordReset({ origin: ORIGIN, email: 'nobody' })).toBe(RESET_NOTICES.sent)
  })

  it('is out of reach when the service fails or nothing answers', async () => {
    server.answerWith(503)
    expect(await requestPasswordReset({ origin: ORIGIN, email: EMAIL })).toBe(
      RESET_NOTICES.unreachable,
    )
    globalThis.fetch = Object.assign(
      async (): Promise<Response> => {
        throw new TypeError('Network request failed')
      },
      { preconnect: offline.preconnect },
    )
    expect(await requestPasswordReset({ origin: ORIGIN, email: EMAIL })).toBe(
      RESET_NOTICES.unreachable,
    )
  })
})

describe('accountSessionOf', () => {
  it('keeps the tokens and dates the access token from now', () => {
    expect(
      accountSessionOf({
        accessToken: 'access',
        refreshToken: 'refresh',
        expiresIn: 3600,
        userId: 'user-1',
        email: 'friend@maester.test',
        now: 1000,
      }),
    ).toEqual({
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: 3_601_000,
      userId: 'user-1',
      email: 'friend@maester.test',
    })
  })
})
