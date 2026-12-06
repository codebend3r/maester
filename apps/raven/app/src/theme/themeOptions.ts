import { THEMES, THEME_MODES } from '@raven/core'
import { THEME_CHOICE_COPY } from '@raven/ui/headless'

// The theme picker, wherever it opens: Settings, the touch header's swap, or a TV's side menu.
export const THEME_PICKER = {
  label: THEME_CHOICE_COPY.theme,
  options: THEMES.map((theme) => ({ key: theme.id, label: theme.name })),
} as const

// How Raven picks its theme, in the web's words: Settings' mode row.
export const THEME_MODE_PICKER = {
  label: THEME_CHOICE_COPY.mode,
  options: Object.values(THEME_MODES).map((key) => ({ key, label: THEME_CHOICE_COPY.modes[key] })),
} as const
