import type { Session } from '@supabase/supabase-js'
import { type ReadyAuthConfig, hasSessionCookie } from '@raven/core'
import {
  AUTH_SESSION_STATUSES,
  type AuthSessionStatus,
  createAuthClient,
  followAccount,
  type SessionSummary,
  summaryOf,
} from '@raven/ui/auth'
import { create } from 'zustand'
import type { AuthClient } from '@/lib/authClient'
import { clearAccountState } from '@/lib/clearAccountState'
import { queryClient } from '@/lib/queryClient'
import { useSongProgress } from '@raven/wren-data'

type CreateClient = (input: Parameters<typeof createAuthClient>[0]) => Promise<AuthClient>

type StartProps = {
  config: ReadyAuthConfig
  createClient?: CreateClient
  // `document.cookie`, read when the session starts.
  cookies?: string
}

type AuthSessionState = {
  client: AuthClient | null
  // The client on its way; null before `start`, which runs once, and resolving null when it could not load.
  clientLoad: Promise<AuthClient | null> | null
  session: SessionSummary | null
  status: AuthSessionStatus
  /**
   * Builds the client once, reads the session the cookie holds and follows every change to it.
   * It answers the client on its way, for a sign-in pressed before it has loaded.
   */
  start: (options: StartProps) => Promise<AuthClient | null>
  // Takes a session as the one signed in, as a change Supabase announces is taken.
  take: (session: Session | null) => void
}

// Hands each song's progress in this browser to whoever is signed in; only another account forgets it.
const keepSongsFor = (session: SessionSummary | null): void =>
  useSongProgress.getState().keepFor({ accountId: session?.userId ?? null })

// Who is signed in on this browser, and the token every `/api/` call carries.
export const useAuthSession = create<AuthSessionState>()((set, get) => ({
  client: null,
  clientLoad: null,
  session: null,
  status: AUTH_SESSION_STATUSES.booting,
  start: ({ config, createClient = createAuthClient, cookies = document.cookie }) => {
    const started = get().clientLoad
    if (started !== null) return started
    // A store emptied while Supabase's code loads (a test's reset) has moved on.
    const settle = (session: Session | null) => {
      if (get().clientLoad === null) return
      const summary = summaryOf(session)
      set({ session: summary, status: AUTH_SESSION_STATUSES.ready })
      keepSongsFor(summary)
    }
    const follow = (client: AuthClient): AuthClient => {
      if (get().clientLoad === null) return client
      set({ client })
      client.onAuthStateChange((_event, session) => get().take(session))
      client.getSession().then(
        ({ data }) => settle(data.session),
        () => settle(null),
      )
      return client
    }
    // Supabase's code failing to load leaves nobody signed in, as a session that fails to read does.
    const clientLoad = createClient({ config }).then(follow, () => {
      settle(null)
      return null
    })
    set({ clientLoad })
    // With no session cookie nobody is signed in, so sign-in draws without waiting for the client.
    if (!hasSessionCookie({ cookies, cookieName: config.cookieName })) settle(null)
    return clientLoad
  },
  take: (session) => {
    const previous = get().session
    const next = summaryOf(session)
    set({ session: next })
    keepSongsFor(next)
    followAccount({ previous, next, queryClient, clearAccountState })
  },
}))
