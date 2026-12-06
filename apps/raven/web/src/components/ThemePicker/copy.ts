import { THEME_TONES } from '@raven/core'

// The corner picker's own words; the mode, its notes and the list's headings are `THEME_CHOICE_COPY`.
export const THEME_PICKER_COPY = {
  saved: 'Saved on this device',
  // What the two slots set, said aloud before them.
  slots: 'The theme to pick',
  // A slot of the Match device mode: the device's scheme it is worn in.
  slotNames: {
    [THEME_TONES.light]: 'When light',
    [THEME_TONES.dark]: 'When dark',
  },
  // The slot the device's scheme is showing now.
  showingNow: 'Showing now',
} as const
