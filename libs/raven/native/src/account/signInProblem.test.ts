import { describe, expect, it } from 'bun:test'
import { AUTH_ERROR_CODES, SIGN_IN_ERRORS } from '@raven/core'

import { signInProblemOf } from '@/account/signInProblem'
import { AUTH_OUTCOMES } from '@/account/supabaseAuth'

const SESSION = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: 1,
  userId: 'u1',
  email: 'viewer@example.com',
}

describe('signInProblemOf', () => {
  it('finds nothing wrong with a sign-in that went through', () => {
    expect(signInProblemOf({ kind: AUTH_OUTCOMES.ok, session: SESSION })).toBeNull()
  })

  it('names a wrong password, an outage, and any other refusal in its own words', () => {
    expect(
      signInProblemOf({
        kind: AUTH_OUTCOMES.refused,
        message: 'Invalid login credentials',
        code: AUTH_ERROR_CODES.invalidCredentials,
      }),
    ).toEqual({ kind: SIGN_IN_ERRORS.badCredentials })
    expect(signInProblemOf({ kind: AUTH_OUTCOMES.unreachable })).toEqual({
      kind: SIGN_IN_ERRORS.unreachable,
    })
    expect(
      signInProblemOf({
        kind: AUTH_OUTCOMES.refused,
        message: 'Email not confirmed',
        code: 'email_not_confirmed',
      }),
    ).toEqual({ kind: SIGN_IN_ERRORS.refused, message: 'Email not confirmed' })
  })
})
