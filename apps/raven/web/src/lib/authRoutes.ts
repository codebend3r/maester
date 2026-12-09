import { AUTH_ROUTES } from '@raven/core'
import { ownPathOf } from '@raven/ui'

export const AUTH_QUERY = {
  returnTo: 'return_to',
  tokenHash: 'token_hash',
  type: 'type',
  email: 'email',
} as const

export const HOME_PATH = '/'
const isAuthPath = (pathname: string): boolean => {
  const normalised = pathname.toLowerCase().replace(/\/+$/, '')
  return Object.values(AUTH_ROUTES).some((route) => route === normalised)
}

/**
 * A same-origin path to return to after signing in, or home. Anything that
 * could leave the origin, or lands on an auth page, is refused.
 */
export const safeReturnPath = (value: string | null): string => {
  const own = ownPathOf(value)
  return own === null || isAuthPath(own.pathname) ? HOME_PATH : own.path
}

type SignInPathProps = { returnTo: string }

export const signInPath = ({ returnTo }: SignInPathProps): string =>
  `${AUTH_ROUTES.signIn}?${new URLSearchParams({ [AUTH_QUERY.returnTo]: returnTo })}`

type CheckEmailPathProps = { email: string }

export const checkEmailPath = ({ email }: CheckEmailPathProps): string =>
  `${AUTH_ROUTES.checkEmail}?${new URLSearchParams({ [AUTH_QUERY.email]: email })}`

type ConfirmUrlProps = { webUrl: string }

// Where an email link lands: raven's confirm route on its own web address.
export const confirmUrl = ({ webUrl }: ConfirmUrlProps): string =>
  `${webUrl.replace(/\/+$/, '')}${AUTH_ROUTES.confirm}`
