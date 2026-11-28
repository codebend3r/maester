import { profileInitialOf, shownNameOf } from '@raven/core'
import { profileQuery } from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'

import { useWrenAccount } from '@/session'
import { accountServers } from '@/stores/activeServer'

/** How Wren shows who is signed in: the name they go by, the letter of it and their picture. */
type AccountProfile = {
  /** The account's username, else its email address; empty while no one is signed in. */
  name: string
  /** The letter the disc wears while there is no picture. */
  initial: string
  /** The picture the account set in raven, a data URL, or null for none. */
  avatar: string | null
}

/**
 * The signed-in account as Wren shows it, from the profile kept in its database (set in raven's
 * Settings): its username and picture while they are read or where it set none, its email and
 * initial stand in.
 */
export const useAccountProfile = (): AccountProfile => {
  const userId = useWrenAccount((state) => state.session?.userId ?? null)
  const email = useWrenAccount((state) => state.session?.email ?? '')
  const profile = useQuery(profileQuery({ client: accountServers, userId })).data
  return {
    name: shownNameOf({ profile, email }),
    initial: profileInitialOf({ profile, email }),
    avatar: profile?.avatar ?? null,
  }
}
