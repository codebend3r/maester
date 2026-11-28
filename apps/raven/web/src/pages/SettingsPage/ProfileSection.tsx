import { type Account, type Profile, isUsernameTaken, typedUsernameOf } from '@raven/core'
import { BUTTON_TONES, Button, classNames } from '@raven/ui'
import { profileQuery } from '@raven/ui/headless'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useId, useRef, useState } from 'react'
import { Avatar } from '@/components/Avatar/Avatar'
import { type AccountKeeping, useAccountKeeping } from '@/lib/accountData'
import { avatarDataUrlOf } from '@/lib/avatarImage'
import { Section } from '@/pages/SettingsPage/Section'
import { PROFILE_COPY } from '@/pages/SettingsPage/profileCopy'
import settings from '@/pages/SettingsPage/SettingsPage.module.scss'
import styles from '@/pages/SettingsPage/ProfileSection.module.scss'

/** What the file picker offers: any image the browser can read, which is then made small. */
const PICTURE_FILES = 'image/*'

const PROBLEM = classNames([settings.error, styles.message])

/** A chosen file the browser could not make into a picture small enough to keep. */
class UnreadablePicture extends Error {}

type SetProfileProps<T> = {
  keeping: AccountKeeping
  /** Writes the change `T` stands for, answering the profile as the database kept it. */
  write: (change: T) => Promise<Profile>
}

/** Writes part of the profile and keeps what the database answered, so every face of it redraws. */
const useSetProfile = <T,>({ keeping, write }: SetProfileProps<T>) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: write,
    onSuccess: (written) => queryClient.setQueryData(profileQuery(keeping).queryKey, written),
  })
}

/** A refused save in the app's words: a file that is no picture, a username already taken, or the database's own. */
const failureOf = (error: Error): string => {
  if (error instanceof UnreadablePicture) return PROFILE_COPY.badPicture
  if (isUsernameTaken(error)) return PROFILE_COPY.taken
  return PROFILE_COPY.failed(error.message)
}

type PictureEditorProps = { keeping: AccountKeeping; profile: Profile; email: string }

/**
 * The picture, and Choose or Replace and Remove beside it. A chosen file is cut to its middle
 * square and made small in the browser, so only a small picture is ever sent; null takes the
 * picture away.
 */
const PictureEditor = ({ keeping, profile, email }: PictureEditorProps) => {
  const input = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const save = useSetProfile({
    keeping,
    write: async (file: File | null) => {
      if (file === null) return keeping.client.setProfile({ avatar: null })
      const avatar = await avatarDataUrlOf(file)
      if (avatar === null) throw new UnreadablePicture('The file is no picture that can be kept.')
      return keeping.client.setProfile({ avatar })
    },
  })
  const hasPicture = profile.avatar !== null
  return (
    <div className={styles.picture}>
      <Avatar profile={profile} email={email} className={styles.face} />
      <div className={styles.pictureControls}>
        <span className={styles.pictureActions}>
          <input
            ref={input}
            type="file"
            accept={PICTURE_FILES}
            className="visually-hidden"
            tabIndex={-1}
            aria-label={PROFILE_COPY.picture}
            onChange={(event) => {
              const file = event.target.files?.item(0) ?? null
              // Cleared, so choosing the same file again still counts as a change.
              event.target.value = ''
              if (file !== null) save.mutate(file)
            }}
          />
          <Button
            aria-describedby={hintId}
            disabled={save.isPending}
            onClick={() => input.current?.click()}
          >
            {hasPicture ? PROFILE_COPY.replacePicture : PROFILE_COPY.choosePicture}
          </Button>
          {hasPicture && (
            <Button
              tone={BUTTON_TONES.quiet}
              disabled={save.isPending}
              onClick={() => save.mutate(null)}
            >
              {PROFILE_COPY.removePicture}
            </Button>
          )}
        </span>
        <p id={hintId} className={styles.hint}>
          {PROFILE_COPY.pictureHint}
        </p>
        {save.isError && (
          <p className={PROBLEM} role="alert">
            {failureOf(save.error)}
          </p>
        )}
      </div>
    </div>
  )
}

type UsernameEditorProps = { keeping: AccountKeeping; profile: Profile }

/**
 * The username, checked as it is typed against the rules every client and the database share.
 * Saved empty, it is cleared and the account goes by its email address again.
 */
const UsernameEditor = ({ keeping, profile }: UsernameEditorProps) => {
  const id = useId()
  const hintId = useId()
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
    <form className={styles.username} onSubmit={submit}>
      <label htmlFor={id} className={styles.label}>
        {PROFILE_COPY.username}
      </label>
      <span className={styles.field}>
        <input
          id={id}
          className={styles.input}
          value={typed}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={problem !== null}
          aria-describedby={problem === null ? hintId : `${hintId} ${problemId}`}
          onChange={(event) => {
            setTyped(event.target.value)
            save.reset()
          }}
        />
        <Button
          type="submit"
          tone={BUTTON_TONES.primary}
          className={styles.save}
          disabled={save.isPending || problem !== null || (username ?? '') === kept}
        >
          {save.isPending ? PROFILE_COPY.saving : PROFILE_COPY.save}
        </Button>
      </span>
      <p id={hintId} className={styles.hint}>
        {PROFILE_COPY.usernameHint}
      </p>
      {problem !== null && (
        <p id={problemId} className={PROBLEM}>
          {PROFILE_COPY.problems[problem]}
        </p>
      )}
      {save.isError && (
        <p className={PROBLEM} role="alert">
          {failureOf(save.error)}
        </p>
      )}
      {save.isSuccess && <output className={styles.message}>{PROFILE_COPY.saved}</output>}
    </form>
  )
}

type ProfileEditorProps = { keeping: AccountKeeping; email: string }

/** The two parts of the profile, once it is read, so the username field starts from what is kept. */
const ProfileEditor = ({ keeping, email }: ProfileEditorProps) => {
  const profile = useQuery(profileQuery(keeping)).data
  return (
    profile !== undefined && (
      <div className={styles.profile}>
        <PictureEditor keeping={keeping} profile={profile} email={email} />
        <UsernameEditor keeping={keeping} profile={profile} />
      </div>
    )
  )
}

type ProfileSectionProps = { account: Account }

/**
 * The account's own username and picture, both optional, kept in its database so they follow
 * it to every app and server. Without an account database to keep them there is no section.
 */
export const ProfileSection = ({ account }: ProfileSectionProps) => {
  const keeping = useAccountKeeping()
  return (
    keeping !== null && (
      <Section icon="image" title={PROFILE_COPY.heading} help={PROFILE_COPY.help}>
        <ProfileEditor keeping={keeping} email={account.email} />
      </Section>
    )
  )
}
