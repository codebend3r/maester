import { THEMES } from '@raven/core'
import { THEME_CHOICE_COPY } from '@raven/ui/headless'

// The theme picker, wherever it opens: Settings, the touch header's swap, or a TV's side menu.
export const THEME_PICKER = {
  label: THEME_CHOICE_COPY.theme,
  options: THEMES.map((theme) => ({ key: theme.id, label: theme.name })),
} as const
