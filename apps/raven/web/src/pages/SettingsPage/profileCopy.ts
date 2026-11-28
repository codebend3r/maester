import { AVATAR_RULES, USERNAME_RULES, type UsernameProblem } from '@raven/core'

const { minLength, maxLength } = USERNAME_RULES

export const PROFILE_COPY = {
  heading: 'Profile',
  help: 'A username and a picture, both up to you. They follow your account to every app and server; without them the apps show your email address and its first letter.',
  picture: 'Profile picture',
  choosePicture: 'Choose picture',
  replacePicture: 'Replace picture',
  removePicture: 'Remove picture',
  pictureHint: `Any image: its middle square is kept, ${AVATAR_RULES.size} pixels a side.`,
  badPicture: 'That file could not be read as a picture, or it came out too large to keep.',
  username: 'Username',
  usernameHint: `${minLength} to ${maxLength} letters, digits, dots, dashes or underscores. Leave it empty to go by your email address.`,
  problems: {
    tooShort: `A username needs at least ${minLength} characters.`,
    tooLong: `A username has at most ${maxLength} characters.`,
    characters: 'Use only letters, digits, dots, dashes and underscores.',
  } as const satisfies Record<UsernameProblem, string>,
  taken: 'That username is taken. Try another.',
  save: 'Save',
  saving: 'Saving',
  saved: 'Saved.',
  failed: (message: string) => `Could not save your profile: ${message}`,
} as const
