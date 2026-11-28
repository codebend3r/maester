import {
  PROFILE_FACES,
  type Profile,
  type ProfileFace,
  profileFaceOf,
  profileInitialOf,
} from '@raven/core'
import { classNames } from '@raven/ui'
import type { ComponentType } from 'react'
import styles from '@/components/Avatar/Avatar.module.scss'

type FaceProps = { avatar: string | null; initial: string }

const Picture = ({ avatar }: FaceProps) => (
  <img className={styles.picture} src={avatar ?? undefined} alt="" decoding="async" />
)

const Letter = ({ initial }: FaceProps) => <>{initial}</>

const FACES = {
  [PROFILE_FACES.picture]: Picture,
  [PROFILE_FACES.initial]: Letter,
} as const satisfies Record<ProfileFace, ComponentType<FaceProps>>

type AvatarProps = {
  /** The account's profile, or undefined while it is read. */
  profile: Profile | undefined
  email: string
  className?: string
}

/**
 * The round face of an account, filling the box its container gives it: the profile's picture,
 * else the first letter of its username or email address. It is decoration: whatever holds it
 * names the account.
 */
export const Avatar = ({ profile, email, className }: AvatarProps) => {
  const avatar = profile?.avatar ?? null
  const Face = FACES[profileFaceOf(avatar)]
  return (
    <span className={classNames([styles.avatar, className])} aria-hidden="true">
      <Face avatar={avatar} initial={profileInitialOf({ profile, email })} />
    </span>
  )
}
