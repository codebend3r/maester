import { RESET_NOTICES, type ResetNotice, type ResetOutcome } from '@raven/core'
import { useRef, useState } from 'react'

type RequestProps = { email: string }

type UsePasswordResetProps = {
  // Asks for the email with the link; it answers every failure as its outcome.
  send: (props: RequestProps) => Promise<ResetOutcome>
}

/**
 * Sign-in's "Forgot password?" on every app: asks for the email with a link to choose a new
 * password, one request at a time, and keeps what the last one came to as a `ResetNotice` each app
 * says in its own words. Asked with no address typed, it says so and sends nothing.
 */
export const usePasswordReset = ({ send }: UsePasswordResetProps) => {
  const [notice, setNotice] = useState<ResetNotice | null>(null)
  const [isBusy, setBusy] = useState(false)
  // A ref, not the state, refuses a second press in the same moment, since the state is a render behind.
  const isRunning = useRef(false)

  const request = ({ email }: RequestProps): void => {
    const trimmed = email.trim()
    if (trimmed === '') {
      setNotice(RESET_NOTICES.needsEmail)
      return
    }
    if (isRunning.current) return
    isRunning.current = true
    setBusy(true)
    setNotice(null)
    const settle = (outcome: ResetNotice) => {
      isRunning.current = false
      setBusy(false)
      setNotice(outcome)
    }
    // A `send` that rejects after all reads as out of reach, so the promise never floats.
    send({ email: trimmed }).then(settle, () => settle(RESET_NOTICES.unreachable))
  }

  return { notice, isBusy, request, clear: () => setNotice(null) }
}
