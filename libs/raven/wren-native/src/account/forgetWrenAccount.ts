import { forgetOnAccountChange } from '@raven/native/headless'

import { useWrenAccount } from '@/session'
import { keepSongProgressForAccount } from '@/stores/songProgress'

// The app's query cache and what else of the account's it lets go of; the session is Wren's own.
type ForgetWrenAccountProps = Omit<Parameters<typeof forgetOnAccountChange>[0], 'session'>

/**
 * Forgets the last account's answers and queue on every change of account, so its music stops
 * rather than counting its listens under the next one's token, then whatever else of the
 * account's the app keeps (`alsoForget`). Each song's progress on the device goes only as another
 * account signs in (`keepSongProgressForAccount`). Hands back the way to stop.
 */
export const forgetWrenAccount = ({ cache, alsoForget }: ForgetWrenAccountProps): (() => void) => {
  const stopForgetting = forgetOnAccountChange({ session: useWrenAccount, cache, alsoForget })
  const stopProgress = keepSongProgressForAccount({ session: useWrenAccount })
  return () => {
    stopForgetting()
    stopProgress()
  }
}
