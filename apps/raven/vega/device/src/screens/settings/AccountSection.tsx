import {
  PROFILE_FACES,
  type Profile,
  type ProfileFace,
  type ScrobbleStatus,
  profileFaceOf,
  profileInitialOf,
  shownNameOf,
} from '@raven/core'
import { SETTING_ROWS, SETTING_SCOPES, profileQuery, profileStandingOf } from '@raven/ui/settings'
import { useQuery } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'

import { accountData } from '@/account/accountData'
import { useAccountSession } from '@/account/session'
import { QueryRows } from '@/components/settings/QueryRows'
import { ActionRow, FactRow } from '@/components/settings/rows'
import { SettingsGroup } from '@/components/settings/SettingsGroup'
import { queries, useIsOwner } from '@/queries/queries'
import { COLOURS, DISPLAY_FONT, FONT_SIZES, RADII, SETTINGS, SPACE } from '@/theme/tokens'

const { profile: PROFILE, scrobbling: SCROBBLING, signIn: SIGN_IN } = SETTING_ROWS

type FaceProps = { profile: Profile | null; email: string }

const PictureFace = ({ profile }: FaceProps) => {
  const uri = profile?.avatar ?? null
  return uri !== null && <Image source={{ uri }} style={styles.picture} />
}

const InitialFace = (props: FaceProps) => (
  <Text style={styles.initial}>{profileInitialOf(props)}</Text>
)

const FACES = {
  [PROFILE_FACES.picture]: PictureFace,
  [PROFILE_FACES.initial]: InitialFace,
} as const satisfies Record<ProfileFace, ComponentType<FaceProps>>

// Who is signed in: their picture, the name they go by, their address, and whether the server is theirs.
const ProfileCard = ({ profile, email }: FaceProps) => {
  const isOwner = useIsOwner()
  const standing = profileStandingOf({ username: profile?.username ?? null, email, isOwner })
  const Face = FACES[profileFaceOf(profile?.avatar ?? null)]
  return (
    <View style={styles.profile}>
      <View style={styles.face}>
        <Face email={email} profile={profile} />
      </View>
      <View style={styles.who}>
        <Text style={styles.name}>{shownNameOf({ profile, email })}</Text>
        {standing !== '' && <Text style={styles.email}>{standing}</Text>}
      </View>
    </View>
  )
}

// Where an account stands with one service: linked and as whom, not linked, or not offered here.
const scrobbleValueOf = ({ username, isAvailable }: ScrobbleStatus): string => {
  if (username !== null) return SCROBBLING.linkedAs(username)
  return isAvailable ? SCROBBLING.notLinked : SCROBBLING.notSetUp
}

/**
 * The account on this TV: who it is, where its listens are sent, and the way out. The picture,
 * the username and the services are changed where there is a keyboard, so here they are read.
 */
export const AccountSection = () => {
  const userId = useAccountSession((state) => state.session?.userId ?? null)
  const email = useAccountSession((state) => state.session?.email ?? '')
  const signOut = useAccountSession((state) => state.signOut)
  // A profile not read yet, or not readable, leaves the address and its initial, which are known.
  const profile = useQuery(profileQuery({ client: accountData, userId })).data ?? null
  const scrobbling = useQuery(queries.scrobblingQuery)
  return (
    <>
      <SettingsGroup
        heading={PROFILE.heading}
        note={PROFILE.elsewhere}
        scope={SETTING_SCOPES.account}
      >
        <ProfileCard email={email} profile={profile} />
      </SettingsGroup>
      <SettingsGroup
        heading={SCROBBLING.heading}
        note={SCROBBLING.note}
        scope={SETTING_SCOPES.account}
      >
        <QueryRows query={scrobbling}>
          {(scrobbling.data ?? []).map((status) => (
            <FactRow
              key={status.service}
              label={SCROBBLING.services[status.service]}
              value={scrobbleValueOf(status)}
            />
          ))}
        </QueryRows>
      </SettingsGroup>
      <SettingsGroup heading={SIGN_IN.heading} scope={null}>
        <ActionRow
          button={SIGN_IN.signOut}
          hint={SIGN_IN.signOutTvHint}
          label={SIGN_IN.signOut}
          onPress={signOut}
        />
      </SettingsGroup>
    </>
  )
}

const styles = StyleSheet.create({
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.large,
    padding: SETTINGS.group.inset,
    backgroundColor: COLOURS.canopy,
  },
  face: {
    width: SETTINGS.picture,
    height: SETTINGS.picture,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.moss,
    overflow: 'hidden',
  },
  picture: { width: SETTINGS.picture, height: SETTINGS.picture },
  initial: { color: COLOURS.bark, fontFamily: DISPLAY_FONT, fontSize: FONT_SIZES.hero },
  who: { flex: 1, gap: SPACE.small },
  name: { color: COLOURS.bark, fontFamily: DISPLAY_FONT, fontSize: FONT_SIZES.title },
  email: { color: COLOURS.lichen, fontSize: SETTINGS.row.hint },
})
