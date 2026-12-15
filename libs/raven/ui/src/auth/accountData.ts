import { AUTH_CONFIG_STATES, type AccountDataClient, accountDataClientsFor } from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import type { ravenQueriesFor } from '@/query/ravenQueries'

type AuthConfigQuery = ReturnType<typeof ravenQueriesFor>['authConfigQuery']

type AccountDataOfProps = {
  authConfigQuery: AuthConfigQuery
  // The signed-in session's access token, read when a call is made; null while no one is.
  readAccessToken: () => string | null
  // Who is signed in, as the app's session store tells a component; null while no one is.
  useUserId: () => string | null
}

export type AccountData = {
  client: AccountDataClient | null
  userId: string | null
  serverId: string | null
  isConfigRead: boolean
}

/**
 * The account database's clients for the server's Supabase project, made once for it, and the
 * hook a component reads them through: the client is null while accounts are off or the server's
 * config is not read yet, and no one is signed in while nobody is, which the account's queries
 * wait on. `serverId` is Raven's own id, which the account names it by.
 */
export const accountDataOf = ({
  authConfigQuery,
  readAccessToken,
  useUserId,
}: AccountDataOfProps) => {
  const accountDataFor = accountDataClientsFor({
    accessToken: async () => readAccessToken(),
    fetch: (url, init) => window.fetch(url, init),
  })
  const useAccountData = (): AccountData => {
    const config = useQuery(authConfigQuery).data
    const userId = useUserId()
    const isReady = !!config && config.state === AUTH_CONFIG_STATES.ready
    return {
      client: isReady ? accountDataFor(config) : null,
      userId,
      serverId: config?.serverId ?? null,
      isConfigRead: !!config,
    }
  }
  return { accountDataFor, useAccountData }
}
