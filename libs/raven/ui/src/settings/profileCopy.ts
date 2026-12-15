import { USERNAME_RULES } from '@raven/core'

// Settings' Profile, in the same words on every host where it shows the same thing.
export const PROFILE_SHARED_COPY = {
  heading: 'Profile',
  username: 'Username',
  taken: 'That username is taken. Try another.',
  saving: 'Saving',
  failed: (message: string) => `Could not save your profile: ${message}`,
  // A username's length problems; each host words the characters one its own way.
  problems: {
    tooShort: `A username needs at least ${USERNAME_RULES.minLength} characters.`,
    tooLong: `A username has at most ${USERNAME_RULES.maxLength} characters.`,
  },
} as const
