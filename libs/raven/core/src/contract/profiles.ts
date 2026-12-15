import { CONTENT_TYPES } from '@shared/http'
import { type Infer, isString, matching, nullable, object } from '@/schema'

/**
 * What a username may be: 3 to 30 letters, digits, `_`, `.` or `-`, unique on the account's
 * Supabase project whatever its case. The database's check on `profiles.username` is the same.
 */
export const USERNAME_RULES = {
  minLength: 3,
  maxLength: 30,
  characters: /^[A-Za-z0-9_.-]*$/,
} as const

// Why a typed username will not do.
export const USERNAME_PROBLEMS = {
  tooShort: 'tooShort',
  tooLong: 'tooLong',
  characters: 'characters',
} as const

export type UsernameProblem = (typeof USERNAME_PROBLEMS)[keyof typeof USERNAME_PROBLEMS]

// The kinds of picture a profile keeps, as their data URLs name them.
export const AVATAR_TYPES = {
  webp: CONTENT_TYPES.webp,
  jpeg: CONTENT_TYPES.jpeg,
  png: CONTENT_TYPES.png,
} as const

export type AvatarType = (typeof AVATAR_TYPES)[keyof typeof AVATAR_TYPES]

/**
 * What a profile picture is: a square `size` pixels a side, encoded as `preferred` (else
 * `fallback`, where a platform cannot write WebP) at `quality`, kept as a data URL of at most
 * `maxLength` characters. The database's check on `profiles.avatar` holds the same limit.
 */
export const AVATAR_RULES = {
  size: 256,
  preferred: AVATAR_TYPES.webp,
  fallback: AVATAR_TYPES.jpeg,
  quality: 0.85,
  maxLength: 200 * 1024,
} as const

const AVATAR_PATTERN = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/

// A profile picture as the database keeps it: a base64 WebP, JPEG or PNG data URL, small enough to keep.
export const isAvatarDataUrl = (value: unknown): value is string =>
  matching(AVATAR_PATTERN)(value) && value.length <= AVATAR_RULES.maxLength

// The account's own profile, both parts optional: null where the account set none.
export const isProfile = object({
  username: nullable(isString),
  avatar: nullable(isString),
})

export type Profile = Infer<typeof isProfile>

// A change to the profile: only the parts named are written, null clearing one.
export type ProfileChanges = Partial<Profile>

// What an account that never set a profile reads.
export const EMPTY_PROFILE = { username: null, avatar: null } as const satisfies Profile

// Why `username` will not do as one, or null when it will. Trim it first, as `typedUsernameOf` does.
export const usernameProblemOf = (username: string): UsernameProblem | null => {
  if (!USERNAME_RULES.characters.test(username)) return USERNAME_PROBLEMS.characters
  if (username.length < USERNAME_RULES.minLength) return USERNAME_PROBLEMS.tooShort
  if (username.length > USERNAME_RULES.maxLength) return USERNAME_PROBLEMS.tooLong
  return null
}

// A typed username as it would be kept: trimmed, null when left empty, with why it will not do.
type TypedUsername = { username: string | null; problem: UsernameProblem | null }

// `typed` read as a username: an empty one clears it, any other is checked as every client and the database check one.
export const typedUsernameOf = (typed: string): TypedUsername => {
  const username = typed.trim()
  if (username === '') return { username: null, problem: null }
  return { username, problem: usernameProblemOf(username) }
}

type ShownNameProps = { profile: Profile | null | undefined; email: string }

// The name an account goes by on screen: its username, else its email address.
export const shownNameOf = ({ profile, email }: ShownNameProps): string =>
  profile?.username ?? email

// The letter a profile without a picture wears: the first of its shown name, upper case.
export const profileInitialOf = (props: ShownNameProps): string =>
  Array.from(shownNameOf(props)).at(0)?.toUpperCase() ?? ''

// What stands for an account: its picture, or the initial of the name it goes by where it set none.
export const PROFILE_FACES = { picture: 'picture', initial: 'initial' } as const

export type ProfileFace = (typeof PROFILE_FACES)[keyof typeof PROFILE_FACES]

// The face an account with `avatar` wears: its picture, or its initial without one.
export const profileFaceOf = (avatar: string | null): ProfileFace =>
  avatar === null ? PROFILE_FACES.initial : PROFILE_FACES.picture
