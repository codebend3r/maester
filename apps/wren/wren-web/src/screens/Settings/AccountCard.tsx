import {
  PROFILE_FACES,
  type ProfileFace,
  profileFaceOf,
  profileInitialOf,
  shownNameOf,
} from '@raven/core'
import { profileQuery } from '@raven/ui/headless'
import { SETTINGS_COPY } from '@raven/wren'
import { useQuery } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { useAccountData } from '@/lib/accountData'
import { queries } from '@/lib/queries'
import { queryClient } from '@/lib/queryClient'
import { signOut } from '@/lib/session'
import { useAuthSession } from '@/stores/authSession'
import { toastFailure } from '@/stores/toast'
import { BUTTON_VARIANTS, Button } from '@/ui/Button/Button'
import { Card } from '@/ui/Card/Card'
import { GroupedList } from '@/ui/GroupedList/GroupedList'
import { NAVIGATION_ROW_VARIANTS, NavigationRow } from '@/ui/NavigationRow/NavigationRow'
import { WREN_ROUTES } from '@/routes'
import styles from '@/screens/Settings/AccountCard.module.scss'

/** Ends the session; the routes then land on sign-in. A sign-out that fails says why. */
const leave = (): void => {
  signOut({ queryClient }).catch(toastFailure)
}

type DiscProps = { initial: string; avatar: string | null }

const Picture = ({ avatar }: DiscProps) => (
  <img className={styles.picture} src={avatar ?? undefined} alt="" />
)

const Initial = ({ initial }: DiscProps) => <>{initial}</>

/** What the disc wears: the account's picture, or the initial of its name where it set none. */
const DISCS = {
  [PROFILE_FACES.picture]: Picture,
  [PROFILE_FACES.initial]: Initial,
} as const satisfies Record<ProfileFace, ComponentType<DiscProps>>

/**
 * The account signed in: its picture, else its initial on a red disc, the name it goes by (the
 * username set in raven's Settings, else its email), and Sign out, which ends the session, after
 * which the routes land on sign-in. The email is the server's `/api/me` and the profile the
 * account's database, so the card shows Sign out at once and the rest as it is read. A server
 * with accounts off has nobody signed in, and no card. Under it, Sign in a TV opens `/link`,
 * which approves the code a TV shows so it signs in as this listener.
 */
export function AccountCard() {
  const userId = useAuthSession((state) => state.session?.userId ?? null)
  const account = useQuery(queries.accountQuery(userId))
  const { client } = useAccountData()
  const profile = useQuery(profileQuery({ client, userId })).data
  const email = account.data?.email ?? ''
  const avatar = profile?.avatar ?? null
  const Disc = DISCS[profileFaceOf(avatar)]
  return (
    userId !== null && (
      <>
        <Card className={styles.card}>
          <span aria-hidden="true" className={styles.avatar}>
            <Disc initial={profileInitialOf({ profile, email })} avatar={avatar} />
          </span>
          <p className={styles.name}>{shownNameOf({ profile, email })}</p>
          <Button label={SETTINGS_COPY.signOut} onPress={leave} variant={BUTTON_VARIANTS.ghost} />
        </Card>
        <GroupedList>
          <NavigationRow
            href={WREN_ROUTES.link}
            label={SETTINGS_COPY.signInTv}
            variant={NAVIGATION_ROW_VARIANTS.settings}
          />
        </GroupedList>
      </>
    )
  )
}
