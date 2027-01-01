import type { AddProblem } from '@raven/native/headless'
import { SETTINGS_FORM_COPY } from '@raven/ui/headless'

type SummaryProps = { first: string; second: string }

/**
 * What Settings says on a phone, a tablet and a TV over the words every Raven shares
 * (`SETTING_ROWS`, `SETTING_CHOICES` and `SETTINGS_FORM_COPY`).
 */
export const SETTINGS_COPY = {
  ...SETTINGS_FORM_COPY,
  cancel: 'Cancel',
  reading: 'Reading the settings',
  // Two things a section is set to, in the phone's list: "1080p, Medium".
  summary: ({ first, second }: SummaryProps) => `${first}, ${second}`,
  profile: {
    ...SETTINGS_FORM_COPY.profile,
    pictureOf: (name: string) => `Profile picture of ${name}`,
    change: 'Change',
    choosePicture: 'Choose a picture',
    badPicture: 'That could not be read as a picture, or it came out too large to keep.',
  },
  deleteEveryDownload: 'Delete every download on this device?',
  scrobbling: {
    ...SETTINGS_FORM_COPY.scrobbling,
    finishInBrowser: 'Finish signing in to Last.fm in your browser, which brings you back here.',
  },
  server: {
    ...SETTINGS_FORM_COPY.server,
    homeAt: (origin: string) => `Home · ${origin}`,
    newName: (name: string) => `New name for ${name}`,
    noAccount: 'Sign in to keep a name on your account.',
    address: 'Server address',
    problems: {
      ...SETTINGS_FORM_COPY.server.problems,
      unreachable: 'That server did not answer. Check the address and try again.',
      signedOut: SETTINGS_FORM_COPY.server.signInToAdd,
    } as const satisfies Record<AddProblem, string>,
  },
  unknownVersion: 'Unknown',
  remoteAccess: {
    ...SETTINGS_FORM_COPY.remoteAccess,
    // Where it stands in the phone's list while the server has no way to look from outside.
    unchecked: 'Not checked',
    badNumber: 'The ports and the upload speed are numbers, or blank.',
    on: 'On',
    off: 'Off',
  },
} as const
