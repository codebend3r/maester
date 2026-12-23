import type { DateFormat } from '@raven/core'
import {
  useDateFormat as useAccountDateFormat,
  useDateFormatSetting as useAccountDateFormatSetting,
  usePinServersSetting as useAccountPinServersSetting,
} from '@raven/ui/headless'

import { useAccountSession } from '@/account/session'
import { accountServers } from '@/stores/activeServer'

// The account whose preferences these are: the device's account servers, and who is signed in.
const useAccount = () => ({
  client: accountServers,
  userId: useAccountSession((state) => state.session?.userId ?? null),
})

// How the account writes its dates: the default until it chooses, and while there is no account to ask.
export const useDateFormat = (): DateFormat => useAccountDateFormat(useAccount())

// Settings' choice of how dates are written, kept on the account.
export const useDateFormatSetting = () => useAccountDateFormatSetting(useAccount())

// Settings' choice of whether pinned libraries name their server, kept on the account.
export const usePinServersSetting = () => useAccountPinServersSetting(useAccount())
