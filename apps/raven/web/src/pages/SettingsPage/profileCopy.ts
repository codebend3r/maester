import { AVATAR_RULES, USERNAME_RULES, type UsernameProblem } from '@raven/core'
import { PROFILE_SHARED_COPY } from '@raven/ui/headless'

const { minLength, maxLength } = USERNAME_RULES

export const PROFILE_COPY = {
  ...PROFILE_SHARED_COPY,
  help: 'A username and a picture, both up to you. They follow your account to every app and server; without them the apps show your email address and its first letter.',
  picture: 'Profile picture',
  choosePicture: 'Choose picture',
  replacePicture: 'Replace picture',
  removePicture: 'Remove picture',
  pictureHint: `Any image: its middle square is kept, ${AVATAR_RULES.size} pixels a side.`,
  badPicture: 'That file could not be read as a picture, or it came out too large to keep.',
  usernameHint: `${minLength} to ${maxLength} letters, digits, dots, dashes or underscores. Leave it empty to go by your email address.`,
  problems: {
    ...PROFILE_SHARED_COPY.problems,
    characters: 'Use only letters, digits, dots, dashes and underscores.',
  } as const satisfies Record<UsernameProblem, string>,
  save: 'Save',
  saved: 'Saved.',
} as const
