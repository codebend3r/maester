import { EMPTY_PROFILE, type Profile, profileInitialOf, shownNameOf } from '@raven/core'
import { profileQuery, profileStandingOf } from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'

import { useAccountSession } from '@/account/session'
import type { SettingsProfileProps } from '@/layouts/settingsKit'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { accountServers } from '@/stores/activeServer'

type FaceOfProps = { profile: Profile; email: string; isOwner: boolean }

// An account's face: its picture, or the letter of its name, over what it goes by.
const faceOf = ({ profile, email, isOwner }: FaceOfProps): SettingsProfileProps => {
  const name = shownNameOf({ profile, email })
  const standing = profileStandingOf({ username: profile.username, email, isOwner })
  return {
    avatar: profile.avatar,
    initial: profileInitialOf({ profile, email }),
    name,
    detail: standing === '' ? null : standing,
    pictureName: SETTINGS_COPY.profile.pictureOf(name),
  }
}

// The account's profile, null while there is no account to ask, under the key every client reads it by.
export const profileQueryOf = (userId: string | null) =>
  profileQuery({ client: accountServers, userId })

type UseProfileFaceProps = { isOwner: boolean }

// Who is signed in, as Settings shows them; null while no one is.
export const useProfileFace = ({ isOwner }: UseProfileFaceProps): SettingsProfileProps | null => {
  const session = useAccountSession((state) => state.session)
  const { data } = useQuery(profileQueryOf(session?.userId ?? null))
  return session === null
    ? null
    : faceOf({ profile: data ?? EMPTY_PROFILE, email: session.email, isOwner })
}
