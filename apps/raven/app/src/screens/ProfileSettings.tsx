import {
  EMPTY_PROFILE,
  type Profile,
  isUsernameTaken,
  profileInitialOf,
  shownNameOf,
  typedUsernameOf,
} from '@raven/core'
import { profileQuery } from '@raven/ui/headless'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import {
  Field,
  SettingsButton,
  SettingsFact,
  SettingsLine,
  SettingsProfile,
  SettingsSection,
  canEditProfile,
} from '@/layouts'
import { PROFILE_COPY } from '@/screens/copy'
import { accountServers } from '@/stores/activeServer'

/** The account's profile, null while there is no account to ask, under the key every client reads it by. */
const profileQueryOf = (userId: string) => profileQuery({ client: accountServers, userId })

/** What a save that did not take says: a username another account goes by, or why else. */
const refusalOf = (error: Error): string =>
  isUsernameTaken(error) ? PROFILE_COPY.taken : PROFILE_COPY.failed(error.message)

type UsernameFormProps = { userId: string; profile: Profile }

/**
 * The username, typed and checked as every client checks one (`typedUsernameOf`) while it is
 * typed; an empty one clears it. The picture is chosen in raven on the web.
 */
const UsernameForm = ({ userId, profile }: UsernameFormProps) => {
  const [typed, setTyped] = useState(profile.username ?? '')
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (username: string | null) => accountServers.setProfile({ username }),
    onSuccess: (written) => queryClient.setQueryData(profileQueryOf(userId).queryKey, written),
  })
  const { problem } = typedUsernameOf(typed)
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
      <Field
        label={PROFILE_COPY.username}
        onChangeText={change}
        onSubmit={({ text }) => send(text)}
        value={typed}
      />
      {problem !== null && <SettingsLine isAlert text={PROFILE_COPY.problems[problem]} />}
      <SettingsButton
        isDisabled={problem !== null || save.isPending}
        onPress={() => send(typed)}
        text={save.isPending ? PROFILE_COPY.saving : PROFILE_COPY.save}
      />
      {save.isSuccess && <SettingsLine text={PROFILE_COPY.saved} />}
      {save.isError && <SettingsLine isAlert text={refusalOf(save.error)} />}
    </>
  )
}

type ProfileSettingsProps = { userId: string; email: string }

/**
 * Profile, at the top of Account: the account's picture (or the letter of its name in its place)
 * and its username, else its email address. Under the thumb the username is changed here; a TV
 * only shows them.
 */
export const ProfileSettings = ({ userId, email }: ProfileSettingsProps) => {
  const query = useQuery(profileQueryOf(userId))
  const profile = query.data ?? EMPTY_PROFILE
  const name = shownNameOf({ profile, email })
  return (
    <SettingsSection
      note={canEditProfile ? PROFILE_COPY.help : PROFILE_COPY.tvHelp}
      title={PROFILE_COPY.heading}
    >
      <SettingsProfile
        avatar={profile.avatar}
        initial={profileInitialOf({ profile, email })}
        name={name}
        pictureName={PROFILE_COPY.pictureOf(name)}
      />
      {!canEditProfile && (
        <SettingsFact
          label={PROFILE_COPY.username}
          value={profile.username ?? PROFILE_COPY.noUsername}
        />
      )}
      {canEditProfile && !!query.data && <UsernameForm profile={query.data} userId={userId} />}
      {query.isError && <SettingsLine isAlert text={PROFILE_COPY.failed(query.error.message)} />}
    </SettingsSection>
  )
}
