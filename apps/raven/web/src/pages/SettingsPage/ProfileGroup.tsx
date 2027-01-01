import {
  type Account,
  type Profile,
  isUsernameTaken,
  shownNameOf,
  typedUsernameOf,
} from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { SETTING_ROWS, profileStandingOf, SETTING_SCOPES, profileQuery } from '@raven/ui/headless'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useId, useRef, useState } from 'react'
import { Avatar } from '@/components/Avatar/Avatar'
import { FieldRow } from '@/components/SettingRows/FieldRow'
import { RowProblem, RowSaid } from '@/components/SettingRows/RowNotes'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { type AccountKeeping, useAccountKeeping } from '@/lib/accountData'
import { avatarDataUrlOf } from '@/lib/avatarImage'
import { useProfile } from '@/lib/profile'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import styles from '@/pages/SettingsPage/ProfileGroup.module.scss'

const COPY = SETTINGS_COPY.profile

// What the file picker offers: any image the browser can read, which is then made small.
const PICTURE_FILES = 'image/*'

// A chosen file the browser could not make into a picture small enough to keep.
class UnreadablePicture extends Error {}

type WriteProfile<T> = (change: T) => Promise<Profile>

type SetProfileProps<T> = {
  keeping: AccountKeeping
  // Writes the change `T` stands for, answering the profile as the database kept it.
  write: WriteProfile<T>
}

// Writes part of the profile and keeps what the database answered, so every face of it redraws.
const useSetProfile = <T,>({ keeping, write }: SetProfileProps<T>) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: write,
    onSuccess: (written) => queryClient.setQueryData(profileQuery(keeping).queryKey, written),
  })
}

// A refused save in the app's words: a file that is no picture, a username already taken, or the database's own.
const failureOf = (error: Error): string => {
  if (error instanceof UnreadablePicture) return COPY.badPicture
  if (isUsernameTaken(error)) return COPY.taken
  return COPY.failed(error.message)
}

type PictureButtonsProps = { keeping: AccountKeeping; profile: Profile }

/**
 * Change picture, and Remove picture while there is one. A chosen file is cut to its middle
 * square and made small in the browser, so only a small picture is ever sent; null takes the
 * picture away.
 */
const PictureButtons = ({ keeping, profile }: PictureButtonsProps) => {
  const input = useRef<HTMLInputElement>(null)
  const save = useSetProfile({
    keeping,
    write: async (file: File | null) => {
      if (file === null) return keeping.client.setProfile({ avatar: null })
      const avatar = await avatarDataUrlOf(file)
      if (avatar === null) throw new UnreadablePicture('The file is no picture that can be kept.')
      return keeping.client.setProfile({ avatar })
    },
  })
  return (
    <>
      <div className={styles.buttons}>
        <input
          ref={input}
          type="file"
          accept={PICTURE_FILES}
          className="visually-hidden"
          tabIndex={-1}
          aria-label={SETTING_ROWS.profile.picture}
          onChange={(event) => {
            const file = event.target.files?.item(0) ?? null
            // Cleared, so choosing the same file again still counts as a change.
            event.target.value = ''
            if (file !== null) save.mutate(file)
          }}
        />
        {profile.avatar !== null && (
          <Button
            tone={BUTTON_TONES.ghost}
            disabled={save.isPending}
            onClick={() => save.mutate(null)}
          >
            {COPY.removePicture}
          </Button>
        )}
        <Button disabled={save.isPending} onClick={() => input.current?.click()}>
          {COPY.changePicture}
        </Button>
      </div>
      {save.isError && (
        <div className={styles.problem}>
          <RowProblem>{failureOf(save.error)}</RowProblem>
        </div>
      )}
    </>
  )
}

type UsernameFormProps = { keeping: AccountKeeping; profile: Profile }

/**
 * The username, checked as it is typed against the rules every client and the database share.
 * Saved empty, it is cleared and the account goes by its email address again.
 */
const UsernameForm = ({ keeping, profile }: UsernameFormProps) => {
  const problemId = useId()
  const kept = profile.username ?? ''
  const [typed, setTyped] = useState(kept)
  const save = useSetProfile({
    keeping,
    write: (username: string | null) => keeping.client.setProfile({ username }),
  })
  const { username, problem } = typedUsernameOf(typed)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (problem === null) save.mutate(username)
  }
  return (
    <form onSubmit={submit}>
      <FieldRow
        label={SETTING_ROWS.profile.username}
        hint={SETTING_ROWS.profile.usernameHint}
        problemId={problem === null ? undefined : problemId}
        value={typed}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={problem !== null}
        onType={(next) => {
          setTyped(next)
          save.reset()
        }}
      >
        <Button
          type="submit"
          disabled={save.isPending || problem !== null || (username ?? '') === kept}
        >
          {save.isPending ? COPY.saving : COPY.save}
        </Button>
      </FieldRow>
      {problem !== null && <RowProblem id={problemId}>{COPY.problems[problem]}</RowProblem>}
      {save.isError && <RowProblem>{failureOf(save.error)}</RowProblem>}
      <RowSaid>{save.isSuccess && COPY.saved}</RowSaid>
    </form>
  )
}

type ProfileGroupProps = { account: Account }

type ProfileRowsProps = ProfileGroupProps & { keeping: AccountKeeping | null }

// Who is signed in, with the picture, then the username once the profile is read, so the field starts from what is kept.
const ProfileRows = ({ account, keeping }: ProfileRowsProps) => {
  const profile = useProfile().data
  const name = shownNameOf({ profile, email: account.email })
  const standing = profileStandingOf({ ...account, username: profile?.username ?? null })
  return (
    <>
      <div className={styles.who}>
        <Avatar profile={profile} email={account.email} className={styles.face} />
        <div className={styles.names}>
          <p className={styles.name}>{name}</p>
          {standing !== '' && <p className={styles.email}>{standing}</p>}
        </div>
        {keeping !== null && profile !== undefined && (
          <PictureButtons keeping={keeping} profile={profile} />
        )}
      </div>
      {keeping !== null && profile !== undefined && (
        <UsernameForm keeping={keeping} profile={profile} />
      )}
    </>
  )
}

/**
 * The account signed in, and its own username and picture, both optional, kept in its database
 * so they follow it to every app and server. Without one to keep them it is the account alone.
 */
export const ProfileGroup = ({ account }: ProfileGroupProps) => {
  const keeping = useAccountKeeping()
  return (
    <SettingGroup heading={SETTING_ROWS.profile.heading} scope={SETTING_SCOPES.account}>
      <ProfileRows account={account} keeping={keeping} />
    </SettingGroup>
  )
}
