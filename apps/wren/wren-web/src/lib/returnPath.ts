import { ownPathOf } from '@raven/ui'
import { WREN_ROUTES } from '@/routes'

// The query sign-in keeps the page asked for in, as raven's web app names it.
const RETURN_TO_PARAM = 'return_to'

type Place = { pathname: string; search: string }

// Where sign-in lives for a listener sent there from `place`, which it comes back to once in.
export const signInPathFrom = ({ pathname, search }: Place): string =>
  `${WREN_ROUTES.signIn}?${new URLSearchParams({ [RETURN_TO_PARAM]: `${pathname}${search}` })}`

/**
 * The page to open after signing in: the one sign-in was reached from, kept in its query, or
 * Home. Only a path on Wren's own origin is taken, and never sign-in itself, so a crafted link
 * can send no one elsewhere.
 */
export const returnPathOf = (search: string): string => {
  const own = ownPathOf(new URLSearchParams(search).get(RETURN_TO_PARAM))
  return own === null || own.pathname === WREN_ROUTES.signIn ? WREN_ROUTES.home : own.path
}
