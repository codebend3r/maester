import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import type { Account, ReadyAuthConfig } from '@raven/core'
import { AUTH_CONFIG_STATES, AUTH_COOKIE, MEMBER_STATUSES } from '@raven/core'
import type { AuthClient } from '@/lib/authClient'
import type { SessionSummary } from '@raven/ui/auth'

// The home server's id, as its account config names it in these tests.
export const HOME_ID = '7a0c2d4e-1f3b-4c5d-8e9f-0a1b2c3d4e5f'

// What the server says about accounts when they are on, pointing at the local stack.
export const readyConfig: ReadyAuthConfig = {
  state: AUTH_CONFIG_STATES.ready,
  serverId: HOME_ID,
  supabaseUrl: 'http://127.0.0.1:54321',
  publishableKey: 'sb_publishable_test',
  webUrl: 'http://localhost:8484',
  cookieName: AUTH_COOKIE,
}

/**
 * The page a signed-in browser starts the session on: Supabase's cookie is there, so the session
 * waits for the client to read it instead of settling signed out before Supabase's code loads.
 */
export const SESSION_PAGE = { cookies: `${AUTH_COOKIE}=base64-test`, search: '', hash: '' } as const

export const ACCOUNT_ID = '0b8e6f2a-4c1d-4e3b-9a7f-5d2c1e8b6a40'

// The session store's view of `fakeAccount` signed in.
export const SIGNED_IN: SessionSummary = { accessToken: 't', userId: ACCOUNT_ID }

export const fakeAccount = (overrides: Partial<Account> = {}): Account => ({
  id: ACCOUNT_ID,
  email: 'viewer@example.com',
  status: MEMBER_STATUSES.approved,
  isOwner: false,
  ...overrides,
})

type FakeSessionProps = {
  userId?: string
  accessToken?: string
}

export const fakeSession = ({
  userId = ACCOUNT_ID,
  accessToken = 'access-token',
}: FakeSessionProps = {}): Session => ({
  access_token: accessToken,
  refresh_token: 'refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: userId,
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-10-18T00:00:00Z',
  },
})

const unused = async (): Promise<never> => {
  throw new Error('The test did not expect this call')
}

type Listener = (event: AuthChangeEvent, session: Session | null) => void

type FakeAuthClientProps = { session?: Session | null; calls?: Partial<AuthClient> }

/**
 * An auth client that answers `getSession` with `session` and tells whoever
 * listened about the events `emit` sends; every other call fails the test
 * unless `calls` answers it.
 */
export const fakeAuthClient = ({ session = null, calls = {} }: FakeAuthClientProps = {}) => {
  const listeners = new Set<Listener>()
  const client: AuthClient = {
    signInWithPassword: unused,
    setSession: unused,
    signUp: unused,
    signOut: unused,
    resend: unused,
    resetPasswordForEmail: unused,
    updateUser: unused,
    verifyOtp: unused,
    refreshSession: unused,
    getSession: async () =>
      session === null
        ? { data: { session: null }, error: null }
        : { data: { session }, error: null },
    onAuthStateChange: (listener) => {
      listeners.add(listener)
      return {
        data: {
          subscription: {
            id: Symbol('listener'),
            callback: listener,
            unsubscribe: () => listeners.delete(listener),
          },
        },
      }
    },
    ...calls,
  }
  type FakeAuthClientEmitProps = { event: AuthChangeEvent; session: Session | null }

  return {
    client,
    listenerCount: () => listeners.size,
    emit: ({ event, session: next }: FakeAuthClientEmitProps) =>
      listeners.forEach((listener) => listener(event, next)),
  }
}
