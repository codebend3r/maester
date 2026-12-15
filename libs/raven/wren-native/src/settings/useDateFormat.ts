import type { DateFormat } from '@raven/core'
import {
  useDateFormat as useAccountDateFormat,
  useDateFormatSetting as useAccountDateFormatSetting,
} from '@raven/ui/headless'
import { SETTINGS_COPY } from '@raven/wren'

import { useWrenAccount } from '@/session'
import { accountServers } from '@/stores/activeServer'
import { useToast } from '@raven/wren-data'

// The account whose preferences these are: the device's account servers, and who is signed in.
const useAccount = () => ({
  client: accountServers,
  userId: useWrenAccount((state) => state.session?.userId ?? null),
})

// How the account writes its dates: the default until it chooses, and while there is no account to ask.
export const useDateFormat = (): DateFormat => useAccountDateFormat(useAccount())

const sayFailed = () => useToast.getState().show(SETTINGS_COPY.dateFormatFailed)

// Settings' choice of how dates are written, kept on the account; a refused change is said in a toast.
export const useDateFormatSetting = () =>
  useAccountDateFormatSetting({ ...useAccount(), onError: sayFailed })
