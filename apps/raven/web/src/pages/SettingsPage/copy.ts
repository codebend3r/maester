import { THEME_TONES } from '@raven/core'
import { SETTINGS_FORM_COPY } from '@raven/ui/headless'

const USED_WHEN_LIGHT = 'Used when light'
const USED_WHEN_DARK = 'Used when dark'

/**
 * What Settings says in a browser and in Raven on a computer, over the words every Raven shares
 * (`SETTING_ROWS`, `SETTING_CHOICES` and `SETTINGS_FORM_COPY`).
 */
export const SETTINGS_COPY = {
  ...SETTINGS_FORM_COPY,
  profile: {
    ...SETTINGS_FORM_COPY.profile,
    badPicture: 'That file could not be read as a picture, or it came out too large to keep.',
  },
  scrobbling: {
    ...SETTINGS_FORM_COPY.scrobbling,
    finishInBrowser:
      'Finish signing in to Last.fm in your browser. This page updates when you come back.',
  },
  signOutFailed: (message: string) => `Could not sign out: ${message}`,
  theme: {
    slot: 'Pick a theme for',
    usedWhen: {
      [THEME_TONES.light]: USED_WHEN_LIGHT,
      [THEME_TONES.dark]: USED_WHEN_DARK,
    },
    usedAlways: 'Used when light or dark',
  },
  captionPreview: 'Subtitle preview',
  // The owner's field for how many requests a day a member may make.
  memberBudget: {
    labelFor: (email: string) => `${email}: requests a day`,
    byDefault: (limit: number) => `Default (${limit})`,
    save: 'Save',
    reset: 'Use default',
  },
  sound: {
    // Raven on a computer plays music one file at a time, so it has no crossfade there.
    noCrossfade: 'Not in Raven for computers yet; it works in the browser and in Wren.',
    equalizer: 'Equalizer',
    preset: 'Preset',
    presetHint: 'Moving a band makes it Custom.',
    bands: 'Equalizer bands',
    band: (hz: number) => (hz >= 1000 ? `${hz / 1000}k` : `${hz}`),
    bandName: (hz: number) => (hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`),
    gain: (db: number) => (db > 0 ? `+${db}` : `${db}`),
    gainName: (db: number) => (db > 0 ? `+${db} dB` : `${db} dB`),
  },
  server: {
    ...SETTINGS_FORM_COPY.server,
    needsHttps: 'Needs an https address: this page cannot reach an http server.',
    newName: 'New name',
    problems: {
      ...SETTINGS_FORM_COPY.server.problems,
      needsHttps:
        'This page is served over https, so it can only reach a server at an https address.',
      unreachable:
        'That server did not answer. Check the address, and that the server lets this page in (its RAVEN_WEB_ORIGINS).',
    },
  },
  development: 'Development build',
  adminLock: {
    heading: 'Admin lock',
    note: 'On in every browser until the admin password is entered there. While it is on, Raven can be watched but not managed, and locked libraries are hidden.',
    reading: 'Reading the admin lock',
    label: 'Admin lock',
    password: 'Admin password',
    turnOff: 'Turn off',
    second: 'second',
    seconds: 'seconds',
    onHint: 'Turning it off asks for the admin password.',
    unavailableSet: 'Set',
    unavailableEnvVar: 'ADMIN_PASSWORD',
    unavailableIn: "in Raven's",
    unavailableTurnOff: 'to turn it off.',
    turnsOnIn: 'Turns on in',
    turnsOnUntil: '. Until then, turning it off needs no password.',
    offHint: 'Off in this browser until you turn it back on.',
  },
} as const
