import { AUTH_ERROR_CODES, SIGN_IN_ERRORS, type SignInError } from '@raven/core'

import { AUTH_OUTCOMES, type AuthOutcome } from '@/account/supabaseAuth'

// Why a typed sign-in did not go through, or null for one that did.
export const signInProblemOf = (outcome: AuthOutcome): SignInError | null => {
  switch (outcome.kind) {
    case AUTH_OUTCOMES.ok:
      return null
    case AUTH_OUTCOMES.unreachable:
      return { kind: SIGN_IN_ERRORS.unreachable }
    case AUTH_OUTCOMES.refused:
      return outcome.code === AUTH_ERROR_CODES.invalidCredentials
        ? { kind: SIGN_IN_ERRORS.badCredentials }
        : { kind: SIGN_IN_ERRORS.refused, message: outcome.message }
    default: {
      const unreachable: never = outcome
      return unreachable
    }
  }
}
