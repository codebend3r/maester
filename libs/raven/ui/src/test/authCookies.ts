import { spyOn } from 'bun:test'
import { AUTH_COOKIE } from '@raven/core'
import { CONTENT_TYPES, HEADERS } from '@shared/http'

const encode = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url')

type SessionOfProps = { padding: number }

// A session Supabase accepts as a sign in answer; `padding` grows it past one cookie.
export const sessionOf = ({ padding }: SessionOfProps) => {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600
  const claims = { sub: 'u1', exp: expiresAt, aud: 'authenticated', role: 'authenticated' }
  return {
    access_token: `${encode({ alg: 'HS256' })}.${encode(claims)}.signature`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
    refresh_token: 'refresh',
    user: {
      id: 'u1',
      aud: 'authenticated',
      email: 'a@example.com',
      user_metadata: { padding: 'x'.repeat(padding) },
      app_metadata: {},
      created_at: '2026-10-18T00:00:00Z',
    },
  }
}

type AnswerProps = { body: unknown; status: number }

export const answer = ({ body, status }: AnswerProps) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { [HEADERS.contentType]: CONTENT_TYPES.json },
        }),
      { preconnect: () => undefined },
    ),
  )

const authCookies = () =>
  document.cookie
    .split(';')
    .map((entry) => entry.trim().split('='))
    .flatMap(([name, ...value]) =>
      (name?.startsWith(AUTH_COOKIE) ?? false) ? [{ name, value: value.join('=') }] : [],
    )

// happy-dom leaves an entry with an empty value behind a removed cookie, so only values count.
export const heldCookies = () => authCookies().filter((cookie) => cookie.value !== '')

export const clearCookies = (): void =>
  document.cookie
    .split(';')
    .map((entry) => entry.trim().split('=')[0])
    .forEach((name) => {
      document.cookie = `${name}=; Path=/; Max-Age=0`
    })
