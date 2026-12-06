import { THEME_TONES } from '@raven/core'
import { THEME_MODES } from '@/lib/themeChoice'

export const THEME_PICKER_COPY = {
  theme: 'Theme',
  saved: 'Saved on this device',
  // What the control that picks the mode sets, said aloud before its choices.
  mode: 'How Raven picks its theme',
  modes: {
    [THEME_MODES.system]: 'Match device',
    [THEME_MODES.single]: 'One theme',
  },
  modeNotes: {
    [THEME_MODES.system]:
      'Raven switches between two themes as your device goes light or dark. Pick one for each.',
    [THEME_MODES.single]: 'Raven always wears this theme, whether your device is light or dark.',
  },
  // What the two slots set, said aloud before them.
  slots: 'The theme to pick',
  // A slot of the Match device mode: the device's scheme it is worn in.
  slotNames: {
    [THEME_TONES.light]: 'When light',
    [THEME_TONES.dark]: 'When dark',
  },
  // The slot the device's scheme is showing now.
  showingNow: 'Showing now',
  // The heading over the themes, for each slot of the Match device mode.
  themeFor: {
    [THEME_TONES.light]: 'Theme when light',
    [THEME_TONES.dark]: 'Theme when dark',
  },
} as const
