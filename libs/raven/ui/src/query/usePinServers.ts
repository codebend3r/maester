import { DEFAULT_ACCOUNT_PREFERENCES } from '@raven/core'
import { type UseAccountChoiceProps, useAccountChoice } from '@/query/useAccountChoice'

// Whether the menus' pinned libraries name their server, on until the account turns it off, and what changes it.
export const usePinServersSetting = (props: UseAccountChoiceProps) => {
  const { value, ...setting } = useAccountChoice({
    ...props,
    name: 'showPinServers',
    fallback: DEFAULT_ACCOUNT_PREFERENCES.showPinServers,
  })
  return { ...setting, isShown: value }
}
