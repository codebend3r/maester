import { type Account, MEMBER_STATUSES } from '@raven/core'

// What the app shows as a whole: reading what this TV keeps, asking who is watching, a refused account, or Raven.
export const APP_STATES = {
  loading: 'loading',
  signIn: 'signIn',
  held: 'held',
  ready: 'ready',
} as const

export type AppState = (typeof APP_STATES)[keyof typeof APP_STATES]

type MemberStatus = Account['status']

// An account the server lets no further in: every one it has not approved.
type HeldStatus = Exclude<MemberStatus, typeof MEMBER_STATUSES.approved>

export const isHeldStatus = (status: MemberStatus): status is HeldStatus =>
  status !== MEMBER_STATUSES.approved

type AppStateOfProps = {
  // A test build's server takes no sign-in, so nobody is asked for.
  isBypassed: boolean
  // Whether this TV's preferences have been read, before which nothing may play by them.
  hasPrefs: boolean
  // Whether the kept session has been read.
  isLoaded: boolean
  isSignedIn: boolean
  // Who the server says is watching: undefined while it has not answered.
  account: Pick<Account, 'status'> | undefined
  // Whether that answer is still on its way; one that failed is not, and its screens say so.
  isAsking: boolean
}

export const appStateOf = ({
  isBypassed,
  hasPrefs,
  isLoaded,
  isSignedIn,
  account,
  isAsking,
}: AppStateOfProps): AppState => {
  if (!hasPrefs) return APP_STATES.loading
  if (isBypassed) return APP_STATES.ready
  if (!isLoaded) return APP_STATES.loading
  if (!isSignedIn) return APP_STATES.signIn
  if (account === undefined) return isAsking ? APP_STATES.loading : APP_STATES.ready
  return isHeldStatus(account.status) ? APP_STATES.held : APP_STATES.ready
}
