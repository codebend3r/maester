import { contrastRatio, THEME_TONES, type ThemeTone } from '@raven/core'

import type { AppTheme, Palette } from '@/theme/appTheme'
import { RAVEN_MARK } from '@/theme/brand/ravenMark'

// How the mark may be drawn: the brand's own ink with its red eye, the theme's leaf, or one colour.
export const LOGO_LOOKS = { inked: 'inked', leaf: 'leaf', mono: 'mono' } as const

export type LogoLook = (typeof LOGO_LOOKS)[keyof typeof LOGO_LOOKS]

// The mark's body on each ground, as the web's two files draw it.
const INK_BY_TONE = {
  [THEME_TONES.dark]: RAVEN_MARK.colours.onDark,
  [THEME_TONES.light]: RAVEN_MARK.colours.onLight,
} as const satisfies Record<ThemeTone, string>

// The least the eye stands out from the body: WCAG's 3:1 for the parts of a graphic.
export const EYE_CONTRAST = 3

type EyeOfProps = { body: string; palette: Palette }

type ContrastOf = (colour: string) => number

/**
 * The mark's eye on `body`: its red wherever the red stands out by `EYE_CONTRAST`, else whichever
 * of the theme's ground, its ink on the accent and its text stands out most, so a red leaf or a
 * one-colour mark never loses its eye.
 */
const eyeOf = ({ body, palette }: EyeOfProps): string => {
  const contrastOf: ContrastOf = (colour) =>
    contrastRatio({ foreground: colour, background: body }) ?? 0
  if (contrastOf(RAVEN_MARK.colours.eye) >= EYE_CONTRAST) return RAVEN_MARK.colours.eye
  return [palette.ground, palette.onAccent, palette.text].reduce((best, each) =>
    contrastOf(each) > contrastOf(best) ? each : best,
  )
}

// What the mark's body and eye are painted with.
type LogoColours = { body: string; eye: string }

type LogoColoursOfProps = { look: LogoLook; theme: AppTheme }

type BodyOf = (theme: AppTheme) => string

// The mark's body in each look.
const BODY_BY_LOOK = {
  [LOGO_LOOKS.inked]: (theme) => INK_BY_TONE[theme.tone],
  [LOGO_LOOKS.leaf]: (theme) => theme.palette.accent,
  [LOGO_LOOKS.mono]: (theme) => theme.palette.text,
} as const satisfies Record<LogoLook, BodyOf>

// What the mark's body and eye are painted with, in `look`, for `theme`.
export const logoColoursOf = ({ look, theme }: LogoColoursOfProps): LogoColours => {
  const body = BODY_BY_LOOK[look](theme)
  return { body, eye: eyeOf({ body, palette: theme.palette }) }
}
