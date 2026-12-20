import { SIGN_IN_ERRORS } from '@raven/core'
import { useDeviceLink } from '@raven/ui/headless'
import { useLocation, useNavigate } from 'react-router-dom'
import { isOnDesktop } from '@/lib/desktopHost'
import { openMacSignIn } from '@/lib/deviceSignIn'
import { returnPathOf } from '@/lib/returnPath'
import { signInWithDeviceSession } from '@/lib/signIn'
import { AccountForm } from '@/screens/SignIn/AccountForm'
import { SIGN_IN_FRAMES } from '@/screens/SignIn/SignInFrame'
import { useSignInFlow } from '@/screens/SignIn/useSignInFlow'
import { useFormFactor } from '@/theme/formFactor'

/**
 * `/sign-in`: the Raven account's email and password, and nothing more. The narrow layout draws
 * it in one column under the mark, the wide one beside the brand's Night half, where Wren for
 * Mac also shows a code a signed-in phone scans to sign it in. Once in, the listener lands on the
 * page they were sent here from, `/link` with a TV's code included, or Home.
 */
export function SignIn() {
  const navigate = useNavigate()
  const { search } = useLocation()
  const onDone = () => navigate(returnPathOf(search), { replace: true })
  const flow = useSignInFlow({ onDone })
  const isMac = isOnDesktop()
  const { link, renewLink } = useDeviceLink({
    open: openMacSignIn,
    isAsking: isMac,
    // A session that will not take shows a new code; `signInWithDeviceSession` never rejects.
    onApproved: (session) => {
      signInWithDeviceSession({ session })
        .then((failure) => (failure === null ? onDone() : renewLink()))
        .catch(renewLink)
    },
  })
  const scan = isMac && link !== null ? { link, onRenew: renewLink } : null
  const Frame = SIGN_IN_FRAMES[useFormFactor()]
  return (
    <Frame isServerDown={(flow.error?.kind ?? null) === SIGN_IN_ERRORS.unreachable} scan={scan}>
      <AccountForm flow={flow} />
    </Frame>
  )
}
