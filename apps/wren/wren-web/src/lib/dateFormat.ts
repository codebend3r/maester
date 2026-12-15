import type { DateFormat } from '@raven/core'
import {
  useDateFormat as useAccountDateFormat,
  useDateFormatSetting as useAccountDateFormatSetting,
} from '@raven/ui/headless'
import { SETTINGS_COPY } from '@raven/wren'
import { useAccountData } from '@/lib/accountData'
import { useToast } from '@raven/wren-data'

// How the account writes its dates: the default until it chooses, and while there is no account to ask.
export const useDateFormat = (): DateFormat => useAccountDateFormat(useAccountData())

const sayFailed = () => useToast.getState().show(SETTINGS_COPY.dateFormatFailed)

// Settings' choice of how dates are written, kept on the account; a refused change is said in a toast.
export const useDateFormatSetting = () =>
  useAccountDateFormatSetting({ ...useAccountData(), onError: sayFailed })
