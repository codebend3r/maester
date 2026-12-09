import { SIGN_IN_ERRORS } from '@raven/native/headless'
import { useRouter } from 'expo-router'

import { useActiveServerName, useSignInFlow } from '@raven/wren-native'
import { WREN_ROUTES } from '@raven/wren-native/headless'
import { SIGN_IN_FRAMES } from '@/screens/signIn/SignInFrame'
import { SIGN_IN_VIEWS } from '@/screens/signIn/StepForms'
import { useFormFactor } from '@/theme/wrenTheme'
import { FORM_FACTORS, type FormFactor } from '@/theme/wrenTokens'
import { SIGN_IN_COPY } from '@raven/wren'

/**
 * What each layout names itself to the phone approving its code. Only a tablet shows one: a
 * phone signs in with its own keyboard and saved password.
 */
const DEVICE_NAMES = {
  [FORM_FACTORS.phone]: undefined,
  [FORM_FACTORS.tablet]: SIGN_IN_COPY.tabletName,
} as const satisfies Record<FormFactor, string | undefined>

/**
 * The first launch: the raven account's email and password, over `@raven/native`'s
 * `signInFlowFor`. It never asks for a PIN. A phone draws it in one column; a tablet draws the
 * form on the left and, on the brand's Night half to its right, a code a phone scans to sign the
 * tablet in with nothing typed.
 */
export function SignIn() {
  const router = useRouter()
  const serverName = useActiveServerName()
  const openTabs = () => router.replace(WREN_ROUTES.home)
  const formFactor = useFormFactor()
  const flow = useSignInFlow({
    initial: { email: '', password: '' },
    onDone: openTabs,
    deviceName: DEVICE_NAMES[formFactor],
  })
  const Frame = SIGN_IN_FRAMES[formFactor]
  const StepForm = SIGN_IN_VIEWS[flow.step.kind]
  return (
    <Frame
      scan={flow.link === null ? null : { link: flow.link, onRenew: flow.renewLink }}
      server={{
        name: serverName,
        isDown: (flow.error?.kind ?? null) === SIGN_IN_ERRORS.unreachable,
      }}
    >
      <StepForm flow={flow} onDone={openTabs} />
    </Frame>
  )
}
