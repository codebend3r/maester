import {
  type AccountDataClient,
  type AccountPreferences,
  DEFAULT_DATE_FORMAT,
  type DateFormat,
} from '@raven/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { accountPreferencesQuery } from '@/query/accountQueries'

type PreferencesClient = Pick<AccountDataClient, 'readPreferences' | 'setPreferences'>

type UseDateFormatProps = {
  // What reads the account's preferences, or null while nothing does.
  client: Pick<PreferencesClient, 'readPreferences'> | null
  // Who is signed in; null while no one is.
  userId: string | null
}

// How the account writes its dates: the default until it chooses, and while there is no account to ask.
export const useDateFormat = (props: UseDateFormatProps): DateFormat =>
  useQuery(accountPreferencesQuery(props)).data?.dateFormat ?? DEFAULT_DATE_FORMAT

type UseDateFormatSettingProps = Pick<UseDateFormatProps, 'userId'> & {
  client: PreferencesClient | null
  // Told a change was refused, for an app that says so somewhere else than beside the setting.
  onError?: (error: Error) => void
}

/**
 * Settings' choice of how dates are written: the format in use, shown at once while a change
 * saves and put back when it is refused. The row is written whole, so a change reads the
 * account's other choices first and sends them as they are, never the defaults a device that has
 * not read them yet would hold. With no client or nobody signed in there is no account to keep
 * the choice on, and `canChange` is false.
 */
export const useDateFormatSetting = ({ client, userId, onError }: UseDateFormatSettingProps) => {
  const queryClient = useQueryClient()
  const query = accountPreferencesQuery({ client, userId })
  const kept = useQuery(query).data?.dateFormat ?? DEFAULT_DATE_FORMAT
  const save = useMutation({
    mutationFn: async (dateFormat: DateFormat): Promise<AccountPreferences> => {
      if (client === null) throw new Error('There is no account to keep the date format for.')
      return client.setPreferences({ ...(await client.readPreferences()), dateFormat })
    },
    onSuccess: (written) => queryClient.setQueryData(query.queryKey, written),
    onError,
  })
  return {
    canChange: client !== null && userId !== null,
    format: save.isPending ? save.variables : kept,
    change: save.mutate,
    error: save.error,
  }
}
