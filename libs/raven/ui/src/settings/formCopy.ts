import {
  RESET_NOTICES,
  type ResetOutcome,
  SCROBBLE_OUTCOMES,
  type ScrobbleOutcome,
  USERNAME_RULES,
  type UsernameProblem,
} from '@raven/core'

type StreamsProps = { quality: string; streams: number }

/**
 * What a Settings that can be edited says around its rows (`SETTING_ROWS`), in the same words in
 * the browser, on a computer and in the device app: what a form asks for, what was saved and what
 * was refused. Each app adds what only it says.
 */
export const SETTINGS_FORM_COPY = {
  saveFailed: (message: string) => `Could not save: ${message}`,
  profile: {
    changePicture: 'Change picture',
    removePicture: 'Remove picture',
    save: 'Save',
    saving: 'Saving',
    saved: 'Saved.',
    failed: (message: string) => `Could not save your profile: ${message}`,
    taken: 'That username is taken. Try another.',
    problems: {
      tooShort: `A username needs at least ${USERNAME_RULES.minLength} characters.`,
      tooLong: `A username has at most ${USERNAME_RULES.maxLength} characters.`,
      characters: 'Use only letters, digits, dots, dashes and underscores.',
    } as const satisfies Record<UsernameProblem, string>,
  },
  scrobbling: {
    reading: 'Reading the scrobbling services',
    tokenHint: 'Link with a user token.',
    linkService: (service: string) => `Link ${service}`,
    unlinkService: (service: string) => `Unlink ${service}`,
    unlinkFailed: (message: string) => `Could not unlink: ${message}`,
    token: 'User token',
    tokenFrom: 'Paste it from your ListenBrainz settings page.',
    linking: 'Linking',
    linkFailed: (message: string) => `Could not link: ${message}`,
    // How Last.fm's sign-in ended, said as the browser comes back from it.
    outcomes: {
      [SCROBBLE_OUTCOMES.linked]: 'Last.fm is linked.',
      [SCROBBLE_OUTCOMES.failed]: 'Last.fm could not be linked. Try again.',
    } as const satisfies Record<ScrobbleOutcome, string>,
  },
  server: {
    home: 'Home',
    more: (name: string) => `More for ${name}`,
    switchTo: (name: string) => `Use ${name}`,
    rename: 'Rename',
    save: 'Save',
    remove: 'Remove',
    badName: 'A name needs 1 to 80 characters, with no hidden ones.',
    adding: 'Checking',
    addressExample: 'https://raven.example.com:8443',
    signInToAdd: 'Sign in to keep more servers on your account.',
    failed: (message: string) => `That did not work: ${message}`,
    problems: {
      address:
        'That is not a server address. Type its http or https address, with its port if it has one.',
      listed: 'That server is already on your list.',
      full: 'Your list is full. Remove a server first.',
      tooOld: 'That server is too old to switch to. Update it first.',
    },
  },
  defaultPins: 'Default pins',
  reset: {
    question: 'Every server setting goes back to its default.',
    confirm: 'Reset all',
    done: 'Every setting is back to its default.',
    failed: (message: string) => `Could not reset: ${message}`,
  },
  scans: {
    reading: 'Reading the scans',
  },
  remoteAccess: {
    checking: 'Checking from outside your network',
    privatePortPlaceholder: 'Same as public',
    streams: ({ quality, streams }: StreamsProps) =>
      `Remote streams are held to ${quality}; your upload carries ${streams} at once.`,
  },
  users: {
    changeFailed: (message: string) => `Could not change access: ${message}`,
    reading: 'Reading the accounts',
    more: (email: string) => `More for ${email}`,
    // What a password reset asked for an account came to.
    reset: {
      [RESET_NOTICES.sent]: (email: string) =>
        `A link to choose a new password is on its way to ${email}.`,
      [RESET_NOTICES.rateLimited]: (email: string) =>
        `${email} was sent an email a moment ago. Wait a minute before sending another.`,
      [RESET_NOTICES.unreachable]: (email: string) =>
        `Could not send ${email} a password reset. Check your connection and try again.`,
    } as const satisfies Record<ResetOutcome, (email: string) => string>,
  },
} as const
