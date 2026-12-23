import { type AccountDataClient, DEFAULT_DATE_FORMAT, type DateFormat } from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import { accountPreferencesQuery } from '@/query/accountQueries'
import { type UseAccountChoiceProps, useAccountChoice } from '@/query/useAccountChoice'

type UseDateFormatProps = {
  // What reads the account's preferences, or null while nothing does.
  client: Pick<AccountDataClient, 'readPreferences'> | null
  // Who is signed in; null while no one is.
  userId: string | null
}

// How the account writes its dates: the default until it chooses, and while there is no account to ask.
export const useDateFormat = (props: UseDateFormatProps): DateFormat =>
  useQuery(accountPreferencesQuery(props)).data?.dateFormat ?? DEFAULT_DATE_FORMAT

// Settings' choice of how dates are written, kept as `useAccountChoice` keeps one.
export const useDateFormatSetting = (props: UseAccountChoiceProps) => {
  const { value, ...setting } = useAccountChoice({
    ...props,
    name: 'dateFormat',
    fallback: DEFAULT_DATE_FORMAT,
  })
  return { ...setting, format: value }
}
