import {
  AUTH_CONFIG_STATES,
  type AccountDataClient,
  type AccountPreferences,
  DEFAULT_ACCOUNT_PREFERENCES,
  type Profile,
  createAccountDataClient,
} from '@raven/core'
import { refreshingFetch } from '@raven/native/account'
import { useDateFormat, useDateFormatSetting } from '@raven/ui/settings'

import { useAccountSession } from '@/account/session'
import { api } from '@/server/server'

/**
 * The account's own database, which the server's open sign-in configuration names; null on a
 * server with accounts off. It carries the account's token, renewed once when it is refused. A
 * server that cannot say where the accounts are is a failed read, not an account with nothing.
 */
const accountDataClient = async (): Promise<AccountDataClient | null> => {
  const config = await api.getAuthConfig()
  switch (config.state) {
    case AUTH_CONFIG_STATES.ready:
      return createAccountDataClient({
        supabaseUrl: config.supabaseUrl,
        publishableKey: config.publishableKey,
        accessToken: async () => useAccountSession.getState().session?.accessToken ?? null,
        fetch: refreshingFetch({
          fetch: (url, init) => fetch(url, init),
          refresh: () => useAccountSession.getState().refresh(),
        }),
      })
    case AUTH_CONFIG_STATES.off:
      return null
    case AUTH_CONFIG_STATES.unavailable:
      throw new Error('The server cannot reach the accounts.')
    default: {
      const unreachable: never = config
      return unreachable
    }
  }
}

// What the account keeps for every app: its name and picture, and how it writes its dates.
export const accountData = {
  // Null while there is no account to ask.
  readProfile: async (): Promise<Profile | null> =>
    (await accountDataClient())?.readProfile() ?? null,

  readPreferences: async (): Promise<AccountPreferences> =>
    (await accountDataClient())?.readPreferences() ?? DEFAULT_ACCOUNT_PREFERENCES,

  setPreferences: async (preferences: AccountPreferences): Promise<AccountPreferences> => {
    const client = await accountDataClient()
    if (client === null) throw new Error('There is no account to keep the preferences for.')
    return client.setPreferences(preferences)
  },
}

const useAccountUser = () => ({
  client: accountData,
  userId: useAccountSession((state) => state.session?.userId ?? null),
})

// How the account writes its dates, which every day this app writes follows.
export const useAccountDateFormat = () => useDateFormat(useAccountUser())

// The same choice as Settings changes it.
export const useAccountDateFormatSetting = () => useDateFormatSetting(useAccountUser())
