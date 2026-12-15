import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import {
  AUTH_CONFIG_STATES,
  AUTH_COOKIE,
  AUTH_ERROR_CODES,
  type ReadyAuthConfig,
} from '@raven/core'
import { createAuthClient } from '@/auth/authClient'
import { endSession } from '@/auth/session'
import { answer, clearCookies, heldCookies, sessionOf } from '@/test/authCookies'

const config: ReadyAuthConfig = {
  state: AUTH_CONFIG_STATES.ready,
  supabaseUrl: 'http://127.0.0.1:54321',
  publishableKey: 'sb_publishable_test',
  webUrl: 'http://localhost:5175',
  cookieName: AUTH_COOKIE,
}

const credentials = { email: 'a@example.com', password: 'password' }

const written: string[] = []

type DescriptorOfProps = {
  target: object | null
  key: string
}

const descriptorOf = ({ target, key }: DescriptorOfProps): PropertyDescriptor | undefined => {
  if (target == null) return undefined
  return (
    Object.getOwnPropertyDescriptor(target, key) ??
    descriptorOf({ target: Object.getPrototypeOf(target), key })
  )
}
const cookieDescriptor = descriptorOf({ target: document, key: 'cookie' })

beforeEach(() => {
  written.length = 0
  if (cookieDescriptor?.get == null || cookieDescriptor.set == null) return
  const { get, set } = cookieDescriptor
  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: () => get.call(document),
    set: (value: string) => {
      written.push(value)
      set.call(document, value)
    },
  })
})

afterEach(() => {
  Reflect.deleteProperty(document, 'cookie')
  clearCookies()
  spyOn(globalThis, 'fetch').mockRestore()
})

describe('createAuthClient', () => {
  it('keeps a small session in one host-only maester-auth cookie', async () => {
    answer({ body: sessionOf({ padding: 0 }), status: 200 })
    const client = await createAuthClient({ config })
    const { error } = await client.signInWithPassword(credentials)
    expect(error).toBeNull()
    expect(heldCookies().map((cookie) => cookie.name)).toEqual([AUTH_COOKIE])
    expect(document.cookie).not.toContain('sb-')
    expect(heldCookies()[0]?.value.startsWith('base64-')).toBe(true)
    expect(written.length).toBeGreaterThan(0)
    written.forEach((cookie) => {
      expect(cookie.toLowerCase()).not.toContain('domain=')
      expect(cookie).toContain('Path=/')
      expect(cookie).toContain('SameSite=Lax')
    })
    await client.signOut()
  })

  it('leaves no value in any maester-auth cookie after sign out', async () => {
    answer({ body: sessionOf({ padding: 0 }), status: 200 })
    const client = await createAuthClient({ config })
    await client.signInWithPassword(credentials)
    await client.signOut()
    expect(heldCookies()).toEqual([])
  })

  it('splits a session over one cookie into chunks and removes every one on sign out', async () => {
    answer({ body: sessionOf({ padding: 6000 }), status: 200 })
    const client = await createAuthClient({ config })
    await client.signInWithPassword(credentials)
    const names = heldCookies().map((cookie) => cookie.name)
    expect(names.length).toBeGreaterThan(1)
    expect(names).toEqual(names.map((_name, index) => `${AUTH_COOKIE}.${index}`))
    expect(document.cookie).not.toContain('sb-')
    await client.signOut()
    expect(heldCookies()).toEqual([])
  })

  it('reports Supabase refusals under the codes the screens branch on', async () => {
    answer({
      body: {
        code: 400,
        error_code: AUTH_ERROR_CODES.invalidCredentials,
        msg: 'Invalid login credentials',
      },
      status: 400,
    })
    const client = await createAuthClient({ config })
    const { error } = await client.signInWithPassword(credentials)
    expect(error?.code).toBe(AUTH_ERROR_CODES.invalidCredentials)
    expect(heldCookies()).toEqual([])
  })

  it('removes every chunk of a session that spans three cookies when the session ends', async () => {
    answer({ body: sessionOf({ padding: 5000 }), status: 200 })
    const client = await createAuthClient({ config })
    await client.signInWithPassword(credentials)
    expect(heldCookies().map((cookie) => cookie.name)).toEqual([
      `${AUTH_COOKIE}.0`,
      `${AUTH_COOKIE}.1`,
      `${AUTH_COOKIE}.2`,
    ])

    await endSession({ client })

    expect(heldCookies()).toEqual([])
  })
})
