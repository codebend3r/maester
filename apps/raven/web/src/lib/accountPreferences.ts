import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type AccountPreferences, DEFAULT_ACCOUNT_PREFERENCES, type DateFormat } from '@raven/core'
import { accountPreferencesQuery, useDateFormat as useAccountDateFormat } from '@raven/ui/headless'
import { type AccountKeeping, useAccountData } from '@/lib/accountData'

// How the account writes its dates: the default until it chooses, and while there is no account to ask.
export const useDateFormat = (): DateFormat => useAccountDateFormat(useAccountData())

type UseAccountPreferencesProps = { keeping: AccountKeeping }

/**
 * The account's preferences as a setting shows them, and what changes some of them. The row is
 * written whole, so a change carries the others as they are kept; while it saves it shows at
 * once, and a refused change goes back to what is kept. `isBusy` holds a setting still while a
 * change saves and until the kept ones are read, so the defaults never overwrite them.
 */
export const useAccountPreferences = ({ keeping }: UseAccountPreferencesProps) => {
  const queryClient = useQueryClient()
  const query = accountPreferencesQuery(keeping)
  const read = useQuery(query)
  const kept = read.data ?? DEFAULT_ACCOUNT_PREFERENCES
  const change = useMutation({
    mutationFn: (changed: Partial<AccountPreferences>) =>
      keeping.client.setPreferences({ ...kept, ...changed }),
    onSuccess: (written) => queryClient.setQueryData(query.queryKey, written),
  })
  return {
    preferences: change.isPending ? { ...kept, ...change.variables } : kept,
    change: change.mutate,
    isBusy: change.isPending || read.isPlaceholderData,
    error: change.error,
  }
}
