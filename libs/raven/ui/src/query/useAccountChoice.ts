import type { AccountDataClient, AccountPreferences } from '@raven/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { accountPreferencesQuery } from '@/query/accountQueries'

export type UseAccountChoiceProps = {
  // What reads and writes the account's preferences, or null while nothing does.
  client: Pick<AccountDataClient, 'readPreferences' | 'setPreferences'> | null
  // Who is signed in; null while no one is.
  userId: string | null
  // Told a change was refused, for an app that says so somewhere else than beside the setting.
  onError?: (error: Error) => void
}

type UseNamedChoiceProps<TName extends keyof AccountPreferences> = UseAccountChoiceProps & {
  name: TName
  // What stands until the account's own is read, and with no account to ask.
  fallback: AccountPreferences[TName]
}

/**
 * One of the account's preferences as a setting: the value in use, shown at once while a change
 * saves and put back when it is refused. The row is written whole, so a change reads the
 * account's other choices first and sends them as they are, never the defaults a device that has
 * not read them yet would hold. With no client or nobody signed in there is no account to keep
 * the choice on, and `canChange` is false.
 */
export const useAccountChoice = <TName extends keyof AccountPreferences>({
  client,
  userId,
  onError,
  name,
  fallback,
}: UseNamedChoiceProps<TName>) => {
  const queryClient = useQueryClient()
  const query = accountPreferencesQuery({ client, userId })
  const kept = useQuery(query).data?.[name] ?? fallback
  const save = useMutation({
    mutationFn: async (value: AccountPreferences[TName]): Promise<AccountPreferences> => {
      if (client === null) throw new Error('There is no account to keep this choice for.')
      return client.setPreferences({ ...(await client.readPreferences()), [name]: value })
    },
    onSuccess: (written) => queryClient.setQueryData(query.queryKey, written),
    onError,
  })
  return {
    canChange: client !== null && userId !== null,
    value: save.isPending ? save.variables : kept,
    change: save.mutate,
    error: save.error,
  }
}
