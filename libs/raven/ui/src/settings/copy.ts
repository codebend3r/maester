import {
  THEME_MODES,
  THEME_TONES,
  type ThemeChoice,
  type ThemeTone,
  themeLabelOf,
} from '@raven/core'

// Settings' list of the caller's requests, in the same words on every host.
export const REQUESTS_COPY = {
  reading: 'Reading your requests',
  failed: 'Could not read your requests: ',
  none: 'You have not requested anything yet. Ask for a title on its page in Requests.',
} as const

// Settings' Pinned libraries, in the same words on every host but the help line, which names its menu.
export const PIN_LIST_COPY = {
  ownerDefault:
    'Your pins are the default for every account. Everyone who has not changed theirs sees your changes.',
  following:
    'You follow the default pins, so they change when the admin changes them. Moving or unpinning one makes the list your own.',
  custom: 'These are your own pins. The default pins no longer change them.',
  none: 'Nothing is pinned. Pin a library from the Libraries page.',
  reset: 'Use the default pins',
  resetting: 'Going back',
  moveUp: (name: string) => `Move ${name} up`,
  moveDown: (name: string) => `Move ${name} down`,
  unpinName: (name: string) => `Unpin ${name}`,
  failed: (message: string) => `That did not work: ${message}`,
} as const

type PinStandingProps = { isOwner: boolean; isCustom: boolean }

// Whose pins these are, in a line: the owner's default, the default followed, or the account's own.
export const pinStandingOf = ({ isOwner, isCustom }: PinStandingProps): string => {
  if (isOwner) return PIN_LIST_COPY.ownerDefault
  return isCustom ? PIN_LIST_COPY.custom : PIN_LIST_COPY.following
}

// How Raven picks its theme, in the same words wherever it is picked: the web's corner picker and the device app's Settings.
export const THEME_CHOICE_COPY = {
  // The heading over the themes, and the picker's name in the One theme mode.
  theme: 'Theme',
  // What the control that picks the mode sets, said aloud before its choices.
  mode: 'How Raven picks its theme',
  modes: {
    [THEME_MODES.system]: 'Match device',
    [THEME_MODES.single]: 'One theme',
  },
  // What each mode does, under the mode's control.
  modeNotes: {
    [THEME_MODES.system]:
      'Raven switches between two themes as your device goes light or dark. Pick one for each.',
    [THEME_MODES.single]: 'Raven always wears this theme, whether your device is light or dark.',
  },
  // The heading over the themes, for each slot of the Match device mode.
  themeFor: {
    [THEME_TONES.light]: 'Theme when light',
    [THEME_TONES.dark]: 'Theme when dark',
  },
} as const

type ThemePickerLabelOfProps = {
  choice: ThemeChoice
  // The slot the picker sets while Raven matches the device, or the device's scheme now.
  tone: ThemeTone
}

// What a theme picker is called: the slot's theme while Raven matches the device, else the one theme.
export const themePickerLabelOf = ({ choice, tone }: ThemePickerLabelOfProps): string =>
  themeLabelOf({ choice, tone, labels: THEME_CHOICE_COPY })
