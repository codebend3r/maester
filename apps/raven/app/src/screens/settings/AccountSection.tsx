import { SETTING_ROWS } from '@raven/ui/headless'
import { useRouter } from 'expo-router'

import { useAccountSession } from '@/account/session'
import { useOwnerId } from '@/account/useOwnerId'
import { SettingsAction, SettingsGroup, canEditSettings } from '@/layouts'
import { APP_ROUTES } from '@/routes'
import { ProfileGroup } from '@/screens/settings/ProfileGroup'
import { ScrobblingGroup } from '@/screens/settings/ScrobblingGroup'
import { type SessionProps, forSession } from '@/screens/settings/sectionViews'
import { useProfileFace } from '@/screens/settings/useProfileFace'

const ROWS = SETTING_ROWS.signIn

// The account's profile and the services it scrobbles to, which a server holds or vouches for.
const SignedInGroups = forSession(({ session }: SessionProps) => {
  const isOwner = useOwnerId(session) !== null
  const face = useProfileFace({ isOwner })
  const userId = useAccountSession((state) => state.session?.userId ?? null)
  return (
    <>
      {face !== null && userId !== null && <ProfileGroup face={face} userId={userId} />}
      <ScrobblingGroup session={session} />
    </>
  )
})

/**
 * Who is signed in: their profile, where their listens go, Sign in a TV on a phone or a tablet,
 * which approves the code a TV shows, and Sign out, which sends the viewer back to sign-in.
 */
export const AccountSection = () => {
  const router = useRouter()
  const isSignedIn = useAccountSession((state) => state.session !== null)
  const signOut = useAccountSession((state) => state.signOut)
  return (
    <>
      <SignedInGroups />
      <SettingsGroup heading={ROWS.heading} scope={null}>
        {canEditSettings && isSignedIn && (
          <SettingsAction
            button={{
              text: ROWS.enterCode,
              onPress: () => router.push(APP_ROUTES.link),
            }}
            hint={ROWS.signInTvHint}
            label={ROWS.signInTv}
          />
        )}
        <SettingsAction
          button={{ text: ROWS.signOut, onPress: signOut }}
          hint={canEditSettings ? ROWS.signOutHint : ROWS.signOutTvHint}
          label={ROWS.signOut}
        />
      </SettingsGroup>
    </>
  )
}
