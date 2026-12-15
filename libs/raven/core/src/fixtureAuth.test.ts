import { describe, expect, it } from 'bun:test'
import {
  AUTH_FIELDS,
  GRANTS,
  GRANT_PARAM,
  base64urlJson,
  createFixtureSessions,
  fieldOf,
} from '@/fixtureAuth'
import { isString, object } from '@/schema'

const USER = { id: 'user-1', email: 'friend@maester.test', password: 'secret' }

const isTokens = object({ access_token: isString, refresh_token: isString })

// Bytes counted up from a seed, so every token differs and a test reads them back.
const countingBytes = () => {
  const state = { next: 0 }
  return (size: number): Uint8Array =>
    Uint8Array.from({ length: size }, () => {
      state.next = (state.next + 1) % 256
      return state.next
    })
}

type QueryProps = Record<string, string>

// A query as the stand-in reads one; the library has no `URLSearchParams` in its types.
const queryOf = (values: QueryProps) => ({ get: (name: string) => values[name] ?? null })

const standIn = () => {
  const clock = { now: 1_000 }
  const sessions = createFixtureSessions({
    user: USER,
    now: () => clock.now,
    seconds: () => 3600,
    randomBytes: countingBytes(),
  })
  const signIn = (password: string) =>
    sessions.answerToken({
      query: queryOf({ [GRANT_PARAM]: GRANTS.password }),
      body: JSON.stringify({ [AUTH_FIELDS.email]: USER.email, [AUTH_FIELDS.password]: password }),
    })
  const refresh = (token: string) =>
    sessions.answerToken({
      query: queryOf({ [GRANT_PARAM]: GRANTS.refresh }),
      body: JSON.stringify({ [AUTH_FIELDS.refreshToken]: token }),
    })
  return { clock, sessions, signIn, refresh }
}

const tokensOf = (body: unknown) => {
  if (!isTokens(body)) throw new Error('no session')
  return { access: body.access_token, refresh: body.refresh_token }
}

describe('base64urlJson', () => {
  it("writes JSON as a JWT's unpadded base64url", () => {
    expect(base64urlJson({ alg: 'ES256', typ: 'JWT' })).toBe('eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9')
    expect(base64urlJson('a')).toBe('ImEi')
  })

  it('refuses anything but ASCII', () => {
    expect(() => base64urlJson('é')).toThrow()
  })
})

describe('fieldOf', () => {
  it('reads a string field, and null for anything else', () => {
    expect(fieldOf({ body: '{"a":"b"}', name: 'a' })).toBe('b')
    expect(fieldOf({ body: '{"a":1}', name: 'a' })).toBeNull()
    expect(fieldOf({ body: 'not json', name: 'a' })).toBeNull()
    expect(fieldOf({ body: null, name: 'a' })).toBeNull()
  })
})

describe('createFixtureSessions', () => {
  it('signs the account in with its password, and refuses any other', () => {
    const { sessions, signIn } = standIn()
    const answered = signIn(USER.password)
    expect(answered.status).toBe(200)
    expect(answered.body).toMatchObject({
      token_type: 'bearer',
      expires_in: 3600,
      user: { id: USER.id },
    })
    expect(sessions.isLive(tokensOf(answered.body).access)).toBe(true)
    expect(signIn('wrong')).toMatchObject({
      status: 400,
      body: { error_code: 'invalid_credentials' },
    })
  })

  it('spends a refresh token once', () => {
    const { signIn, refresh } = standIn()
    const { refresh: token } = tokensOf(signIn(USER.password).body)
    expect(refresh(token).status).toBe(200)
    expect(refresh(token)).toMatchObject({
      status: 400,
      body: { error_code: 'refresh_token_not_found' },
    })
  })

  it('ends a session at its time, or at its sign out', () => {
    const { clock, sessions, signIn } = standIn()
    const { access } = tokensOf(signIn(USER.password).body)
    expect(sessions.endOf(access)).toBe(1_000 + 3_600_000)
    clock.now += 3_600_000
    expect(sessions.isLive(access)).toBe(false)
    const second = tokensOf(signIn(USER.password).body)
    expect(sessions.signOut(second.access)).toEqual({ status: 204, body: null })
    expect(sessions.isLive(second.access)).toBe(false)
    expect(sessions.isLive(null)).toBe(false)
  })

  it('answers no other grant, and forgets every session on reset', () => {
    const { sessions, signIn } = standIn()
    expect(sessions.answerToken({ query: queryOf({}), body: null }).status).toBe(404)
    const { access } = tokensOf(signIn(USER.password).body)
    sessions.reset()
    expect(sessions.isLive(access)).toBe(false)
    expect(sessions.minted()).toContain(access)
    expect(sessions.randomToken(3)).toMatch(/^[\w-]{4}$/)
  })
})
