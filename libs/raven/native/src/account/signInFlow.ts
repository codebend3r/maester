import { type ApiClient, SIGN_IN_ERRORS } from '@raven/core'
import type { LinkSite } from '@raven/ui/deviceSignIn'
import { usePasswordReset } from '@raven/ui/headless'
import { useState } from 'react'

import type { AccountSessionStore } from '@/account/accountSessionStore'
import { accountSignInFor } from '@/account/accountSignIn'
import {
  FINISH_OUTCOMES,
  SIGN_IN_STEPS,
  type SignInStep,
  finishSignIn,
} from '@/account/signInSteps'
import { requestPasswordReset } from '@/account/supabaseAuth'
import type { ActiveServerStore } from '@/servers/activeServerStore'
import type { AppServer } from '@/servers/serverList'

type SignInFlowForProps = {
  account: Pick<AccountSessionStore, 'getState'>
  servers: Pick<ActiveServerStore, 'getState'>
  apiOf: (server: AppServer) => ApiClient
  // The one server the account signs in to, `RAVEN_SERVER`.
  server: AppServer
  // Whose web app a device's code opens, so the phone that scans it sees the app being signed in to.
  site: LinkSite
}

type UseSignInFlowProps = {
  initial: { email: string; password: string }
  // Where a finished sign-in goes, and the tickets-off Continue.
  onDone: () => void
  /**
   * What the device calls itself to whoever approves its code, as "Raven on Apple TV". Given, the
   * screen also offers a code to scan (`link`); left out, as Wren on a phone leaves it, nothing is
   * asked.
   */
  deviceName?: string
}

type SubmitAccountProps = { password?: string }

/**
 * The hook that runs sign-in's steps, as both apps do: the account's email and password, or a
 * code scanned and approved on a phone (`accountSignInFor`), and nothing more; no client ever
 * asks for a PIN. Each screen keeps its fields, its layout and its copy, and says the flow's
 * `error`, a `SignInError`, in its own words (`signInErrorTextOf`). "Forgot password?" emails the
 * typed address a link to choose a new one on the web (`requestReset`, said as `resetNotice`);
 * the error and that notice are never both set, so a screen says whichever came last.
 * Made per app at module scope, since a store handed to a hook at render reads to the hooks
 * rule as a hook used as a value.
 */
export const signInFlowFor = ({
  account,
  servers,
  apiOf,
  server: ravenServer,
  site,
}: SignInFlowForProps) => {
  const useAccountSignIn = accountSignInFor({ account, origin: ravenServer.origin, site })

  const useSignInFlow = ({ initial, onDone, deviceName }: UseSignInFlowProps) => {
    const [step, setStep] = useState<SignInStep>({ kind: SIGN_IN_STEPS.account })
    const [email, setEmail] = useState(initial.email)
    const [password, setPassword] = useState(initial.password)
    const reset = usePasswordReset({
      send: ({ email: address }) =>
        requestPasswordReset({ origin: ravenServer.origin, email: address }),
    })

    const finish = async (server: AppServer) => {
      const outcome = await finishSignIn({ servers, server, api: apiOf(server) })
      switch (outcome) {
        case FINISH_OUTCOMES.done:
          onDone()
          return
        case FINISH_OUTCOMES.ticketsOff:
          setStep({ kind: SIGN_IN_STEPS.ticketsOff })
          return
        case FINISH_OUTCOMES.full:
          setError({ kind: SIGN_IN_ERRORS.full })
          return
        case FINISH_OUTCOMES.notAdded:
          setError({ kind: SIGN_IN_ERRORS.notAdded })
          return
        default: {
          const unknown: never = outcome
          return unknown
        }
      }
    }

    const { isBusy, error, setError, submit, link, renewLink } = useAccountSignIn({
      deviceName,
      isAsking: step.kind === SIGN_IN_STEPS.account,
      onSignedIn: async () => {
        setPassword('')
        await finish(ravenServer)
      },
    })

    // `password` is the one just typed, when the field's submit comes before its state.
    const submitAccount = ({ password: typed = password }: SubmitAccountProps = {}) => {
      reset.clear()
      submit({ email, password: typed })
    }

    const requestReset = () => {
      setError(null)
      reset.request({ email })
    }

    return {
      // The code to scan, or null where there is none to show.
      link,
      // Asks for a new code once the last ran out.
      renewLink,
      step,
      email,
      setEmail,
      password,
      setPassword,
      isBusy,
      error,
      submitAccount,
      // What the last "Forgot password?" came to, or null when none was asked since the last submit.
      resetNotice: reset.notice,
      isResetting: reset.isBusy,
      requestReset,
    }
  }
  return useSignInFlow
}
