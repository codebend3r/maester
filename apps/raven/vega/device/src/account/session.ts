import AsyncStorage from '@amazon-devices/react-native-async-storage__async-storage'
import {
  accountSessionStoreFor,
  secretStateStorage,
  settle,
  tokenRenewalFor,
} from '@raven/native/account'
import { create } from 'zustand'

import { RAVEN_SERVER } from '@/server/ravenServer'

const STORAGE_KEY = 'raven-account'

/**
 * Who is signed in on this TV, kept across launches. Vega publishes no keychain for React Native,
 * so the session is in the app's own storage, which no other app on the TV can read. A storage
 * that fails costs only the next launch's sign-in.
 */
export const useAccountSession = accountSessionStoreFor({
  storageKey: STORAGE_KEY,
  origin: RAVEN_SERVER.origin,
  storage: secretStateStorage({
    store: {
      getItemAsync: (key) => AsyncStorage.getItem(key),
      setItemAsync: (key, value) => AsyncStorage.setItem(key, value),
      deleteItemAsync: (key) => AsyncStorage.removeItem(key),
    },
  }),
})

// Renews the account's token before it ends, for as long as the app is open.
export const useTokenRenewal = tokenRenewalFor({ session: useAccountSession })

type SessionLoad = { isLoaded: boolean }

// Whether the kept session has been read, before which nobody can be said to be signed out.
export const useSessionLoad = create<SessionLoad>(() => ({ isLoaded: false }))

// Reads the kept session. One that cannot be read is as good as none: the app asks for the account.
export const loadSession = async (): Promise<void> => {
  await settle({
    work: Promise.resolve(useAccountSession.persist.rehydrate()),
    fallback: undefined,
  })
  useSessionLoad.setState({ isLoaded: true })
}
