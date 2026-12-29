import { create } from 'zustand'
import { type StateStorage, createJSONStorage, persist } from 'zustand/middleware'

import {
  AUTH_OUTCOMES,
  type AccountSession,
  type AuthOutcome,
  isAccountSession,
  refreshSession,
  signInWithPassword,
} from '@/account/supabaseAuth'

type SignInProps = { email: string; password: string }

type AccountSessionState = {
  session: AccountSession | null
  signIn: (input: SignInProps) => Promise<AuthOutcome>
  // Takes a session made elsewhere as this device's own: the one a scanned code was approved for.
  adopt: (session: AccountSession) => void
  // A new access token, or null when there is none to give (signed out, or Supabase unreachable).
  refresh: () => Promise<string | null>
  signOut: () => void
}

const isStoredSession = (value: unknown): value is { session: AccountSession | null } =>
  typeof value === 'object' &&
  value !== null &&
  'session' in value &&
  (value.session === null || isAccountSession(value.session))

type AccountSessionStoreForProps = {
  // The key the signed-in account is kept under, one per app.
  storageKey: string
  // Where it is kept: the secure store, or what the device has instead of one.
  storage: StateStorage
  // The Raven server the account signs in to.
  origin: string
}

// Who is signed in on this device, kept in `storage`; it hydrates only when asked.
export const accountSessionStoreFor = ({
  storageKey,
  storage,
  origin,
}: AccountSessionStoreForProps) => {
  // One refresh at a time: calls that arrive while it runs share its answer.
  let running: Promise<string | null> | null = null
  return create<AccountSessionState>()(
    persist(
      (set, get) => ({
        session: null,
        signIn: async ({ email, password }) => {
          const outcome = await signInWithPassword({
            origin,
            email,
            password,
          })
          if (outcome.kind === AUTH_OUTCOMES.ok) set({ session: outcome.session })
          return outcome
        },
        adopt: (session) => set({ session }),
        refresh: () => {
          running ??= (async () => {
            const { session } = get()
            if (session === null) return null
            const outcome = await refreshSession({ origin, session })
            // Signed out, or in as another account, while it was asked: the answer is nobody's now.
            if (get().session !== session) return null
            if (outcome.kind === AUTH_OUTCOMES.ok) {
              set({ session: outcome.session })
              return outcome.session.accessToken
            }
            if (outcome.kind === AUTH_OUTCOMES.refused) set({ session: null })
            return null
          })().finally(() => {
            running = null
          })
          return running
        },
        signOut: () => set({ session: null }),
      }),
      {
        name: storageKey,
        storage: createJSONStorage(() => storage),
        skipHydration: true,
        partialize: ({ session }) => ({ session }),
        merge: (stored, current) => ({
          ...current,
          session: isStoredSession(stored) ? stored.session : null,
        }),
      },
    ),
  )
}

// One app's account session, as `accountSessionStoreFor` makes it.
export type AccountSessionStore = ReturnType<typeof accountSessionStoreFor>

type AccessTokenNowProps = { session: AccountSessionStore }

// The signed-in account's access token, null when nobody is signed in.
export const accessTokenNow = ({ session }: AccessTokenNowProps): string | null =>
  session.getState().session?.accessToken ?? null
