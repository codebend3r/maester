import { type Profile, isUsernameTaken, typedUsernameOf } from '@raven/core'
import { SETTING_ROWS, SETTING_SCOPES } from '@raven/ui/headless'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import {
  SettingsField,
  SettingsGroup,
  SettingsNotice,
  SettingsProfile,
  canEditSettings,
} from '@/layouts'
import type { SettingsPicture, SettingsProfileProps } from '@/layouts/settingsKit'
import { PICTURE_OUTCOMES, choosePicture } from '@/platform/profilePicture'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { profileQueryOf } from '@/screens/settings/useProfileFace'
import { accountServers } from '@/stores/activeServer'

const ROWS = SETTING_ROWS.profile
const COPY = SETTINGS_COPY.profile

// A chosen file the device could not make into a picture small enough to keep.
class UnreadablePicture extends Error {}

// What a save that did not take says: a file that is no picture, a username another account goes by, or why else.
const refusalOf = (error: Error): string => {
  if (error instanceof UnreadablePicture) return COPY.badPicture
  return isUsernameTaken(error) ? COPY.taken : COPY.failed(error.message)
}

type UserProps = { userId: string }

// Keeps the profile as the account now holds it, so every face of it redraws.
const useKeepProfile = ({ userId }: UserProps) => {
  const queryClient = useQueryClient()
  return (written: Profile) => queryClient.setQueryData(profileQueryOf(userId).queryKey, written)
}

type UsernameFieldProps = UserProps & { profile: Profile }

/**
 * The username, typed and checked as every client checks one (`typedUsernameOf`) while it is
 * typed; an empty one clears it.
 */
const UsernameField = ({ userId, profile }: UsernameFieldProps) => {
  const [typed, setTyped] = useState(profile.username ?? '')
  const save = useMutation({
    mutationFn: (username: string | null) => accountServers.setProfile({ username }),
    onSuccess: useKeepProfile({ userId }),
  })
  const { username, problem } = typedUsernameOf(typed)
  const isUnchanged = username === profile.username
  const send = (text: string) => {
    const sent = typedUsernameOf(text)
    if (sent.problem === null) save.mutate(sent.username)
  }
  const change = (text: string) => {
    setTyped(text)
    save.reset()
  }
  return (
    <>
      <SettingsField
        button={{
          text: save.isPending ? COPY.saving : COPY.save,
          isDisabled: problem !== null || save.isPending || isUnchanged,
        }}
        hint={ROWS.usernameHint}
        label={ROWS.username}
        onChangeText={change}
        onSubmit={send}
        value={typed}
      />
      {problem !== null && <SettingsNotice isAlert text={COPY.problems[problem]} />}
      {save.isSuccess && <SettingsNotice text={COPY.saved} />}
      {save.isError && <SettingsNotice isAlert text={refusalOf(save.error)} />}
    </>
  )
}

const PICTURE_ACTIONS = { choose: 'choose', remove: 'remove' } as const

// The profile's picture, chosen from the device's own photos or taken away.
const usePicture = ({ userId, profile }: UsernameFieldProps) => {
  const keep = useKeepProfile({ userId })
  const save = useMutation({
    mutationFn: async (isRemoving: boolean): Promise<Profile | null> => {
      if (isRemoving) return accountServers.setProfile({ avatar: null })
      const choice = await choosePicture()
      if (choice.outcome === PICTURE_OUTCOMES.cancelled) return null
      if (choice.outcome === PICTURE_OUTCOMES.unreadable) {
        throw new UnreadablePicture('The file is no picture that can be kept.')
      }
      return accountServers.setProfile({ avatar: choice.avatar })
    },
    onSuccess: (written) => {
      if (written !== null) keep(written)
    },
  })
  const remove = {
    key: PICTURE_ACTIONS.remove,
    label: COPY.removePicture,
    isDestructive: true,
    onPress: () => save.mutate(true),
  }
  const picture: SettingsPicture = {
    label: ROWS.picture,
    text: COPY.change,
    name: COPY.changePicture,
    isDisabled: save.isPending,
    actions: [
      {
        key: PICTURE_ACTIONS.choose,
        label: COPY.choosePicture,
        isDestructive: false,
        onPress: () => save.mutate(false),
      },
      ...(profile.avatar === null ? [] : [remove]),
    ],
  }
  return { picture, error: save.error }
}

type ProfileRowsProps = UsernameFieldProps & { face: SettingsProfileProps }

// The profile, changed where it is under the thumb.
const EditedProfile = ({ userId, profile, face }: ProfileRowsProps) => {
  const { picture, error } = usePicture({ userId, profile })
  return (
    <>
      <SettingsProfile {...face} picture={picture} />
      {error !== null && <SettingsNotice isAlert text={refusalOf(error)} />}
      <UsernameField profile={profile} userId={userId} />
    </>
  )
}

type ProfileGroupProps = UserProps & { face: SettingsProfileProps }

/**
 * The account's picture, or the letter of its name in its place, and its username, else its
 * email address. Both are changed under the thumb, once they have been read; a TV only shows them.
 */
export const ProfileGroup = ({ userId, face }: ProfileGroupProps) => {
  const { data, error } = useQuery(profileQueryOf(userId))
  const edited = canEditSettings ? (data ?? null) : null
  return (
    <SettingsGroup
      heading={ROWS.heading}
      note={canEditSettings ? null : ROWS.elsewhere}
      scope={SETTING_SCOPES.account}
    >
      {edited === null && <SettingsProfile {...face} />}
      {edited !== null && <EditedProfile face={face} profile={edited} userId={userId} />}
      {error !== null && <SettingsNotice isAlert text={COPY.failed(error.message)} />}
    </SettingsGroup>
  )
}
