import { SIGN_IN_ERRORS } from '@raven/core'
import { useLocation, useNavigate } from 'react-router-dom'
import { returnPathOf } from '@/lib/returnPath'
import { AccountForm } from '@/screens/SignIn/AccountForm'
import { SIGN_IN_FRAMES } from '@/screens/SignIn/SignInFrame'
import { useSignInFlow } from '@/screens/SignIn/useSignInFlow'
import { useFormFactor } from '@/theme/formFactor'

/**
 * `/sign-in`: the raven account's email and password, and nothing more. The narrow layout draws
 * it in one column under the mark, the wide one beside the brand's Night half. Once in, the
 * listener lands on the page they were sent here from, `/link` with a TV's code included, or Home.
 */
export function SignIn() {
  const navigate = useNavigate()
  const { search } = useLocation()
  const flow = useSignInFlow({ onDone: () => navigate(returnPathOf(search), { replace: true }) })
  const Frame = SIGN_IN_FRAMES[useFormFactor()]
  return (
    <Frame isServerDown={(flow.error?.kind ?? null) === SIGN_IN_ERRORS.unreachable}>
      <AccountForm flow={flow} />
    </Frame>
  )
}
