import { describe, expect, it } from 'bun:test'
import { contrastRatio, THEME_TONES } from '@raven/core'

import { EYE_CONTRAST, LOGO_LOOKS, logoColoursOf } from '@/layouts/logoColours'
import { APP_THEMES, type AppTheme } from '@/theme/appTheme'
import { RAVEN_MARK } from '@/theme/brand/ravenMark'

type Ground = { name: string; theme: AppTheme }

// Every theme as a screen draws it, and as the player's dark stage draws it.
const GROUNDS = APP_THEMES.flatMap((theme): Ground[] => [
  { name: theme.id, theme },
  {
    name: `${theme.id} over the picture`,
    theme: { ...theme, tone: THEME_TONES.dark, palette: theme.overPicture },
  },
])

const LOOKS = Object.values(LOGO_LOOKS)

describe('logoColoursOf', () => {
  it.each(GROUNDS.flatMap(({ name, theme }) => LOOKS.map((look) => [name, look, theme] as const)))(
    'gives %s in the %s look an eye that stands out from the body',
    (_name, look, theme) => {
      const { body, eye } = logoColoursOf({ look, theme })
      expect(contrastRatio({ foreground: eye, background: body }) ?? 0).toBeGreaterThanOrEqual(
        EYE_CONTRAST,
      )
    },
  )

  it.each(APP_THEMES.map((theme) => [theme.id, theme] as const))(
    'keeps the red eye on the inked mark in %s',
    (_id, theme) => {
      expect(logoColoursOf({ look: LOGO_LOOKS.inked, theme }).eye).toBe(RAVEN_MARK.colours.eye)
    },
  )
})
