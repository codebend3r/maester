import { SIGN_IN_ERRORS } from '@raven/core'
import type { LinkSite } from '@raven/ui/deviceSignIn'

import type { AccountSessionStore } from '@/account/accountSessionStore'
import { signInProblemOf } from '@/account/signInProblem'
import { accountSessionOf } from '@/account/supabaseAuth'
import { useDeviceLink } from '@/account/useDeviceLink'
import { useSubmit } from '@/account/useSubmit'

type AccountSignInForProps = {
  account: Pick<AccountSessionStore, 'getState'>
  // The Raven server the account signs in to.
  origin: string
  // Whose web app the code opens, so the phone that scans it sees the app being signed in to.
  site: LinkSite
}

type UseAccountSignInProps = {
  // What the device calls itself to whoever approves its code; undefined offers no code.
  deviceName: string | undefined
  // Whether the screen is asking for the account, the only step a code is offered on.
  isAsking: boolean
  // What is left to do once `account` holds the session; the form stays busy until it is done.
  onSignedIn?: () => Promise<void>
}

type SubmitProps = { email: string; password: string }

const NOTHING_LEFT = async (): Promise<void> => undefined

/**
 * The two ways into an account: an email and a password, or a code a signed-in phone scans and
 * approves (`link`, null while there is none to show). Either leaves a session in `account`, then
 * runs `onSignedIn`; a typed one that did not go through says why as `error`. Made per app at
 * module scope, as `signInFlowFor` is.
 */
export const accountSignInFor = ({ account, origin, site }: AccountSignInForProps) => {
  const useAccountSignIn = ({
    deviceName,
    isAsking,
    onSignedIn = NOTHING_LEFT,
  }: UseAccountSignInProps) => {
    const { isBusy, error, setError, run } = useSubmit()
    const { link, renewLink } = useDeviceLink({
      origin,
      deviceName,
      site,
      isAsking,
      onApproved: (session) => {
        account.getState().adopt(accountSessionOf({ ...session, now: Date.now() }))
        run(onSignedIn)
      },
    })

    const submit = ({ email, password }: SubmitProps): void => {
      const address = email.trim()
      if (address === '' || password === '') {
        setError({ kind: SIGN_IN_ERRORS.missing })
        return
      }
      run(async () => {
        const problem = signInProblemOf(
          await account.getState().signIn({ email: address, password }),
        )
        if (problem !== null) {
          setError(problem)
          return
        }
        await onSignedIn()
      })
    }

    return { isBusy, error, setError, submit, link, renewLink }
  }
  return useAccountSignIn
}
