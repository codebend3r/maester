import {
  AUDIO_CHIP_TONES,
  type AudioChipHue,
  DEFAULT_THEME,
  RATING_SOURCES,
  type RatingSource,
  THEMES,
  type ThemeId,
  type ThemeTone,
  themeOf,
} from '@raven/core'
import { tokenReaderOf } from '@raven/native/headless'
import { designTokenValues, themeTokens } from '@raven/ui/designTokens'

import {
  AUDIO_CHIP_TOKENS,
  CHIP_TOKENS,
  OVER_PICTURE_TOKENS,
  PALETTE_TOKENS,
  RATING_TOKENS,
  REQUESTED_TOKENS,
  STUDIO_TOKENS,
  SUSPENSION_TOKENS,
} from '@/theme/tokenNames'

const READER = "raven's app"

const root = tokenReaderOf({ tokens: designTokenValues, owner: READER })

const { size } = root

// A colour globals.scss gives every theme alike.
const fixed = root.colour

export type Palette = Record<keyof typeof PALETTE_TOKENS, string>

// The picture's chips' fills and their ink, the same in every theme and over the video.
export const CHIP_COLOURS = {
  ink: fixed(CHIP_TOKENS.ink),
  p320: fixed(CHIP_TOKENS.p320),
  p480: fixed(CHIP_TOKENS.p480),
  p720: fixed(CHIP_TOKENS.p720),
  p1080: fixed(CHIP_TOKENS.p1080),
  uhd: fixed(CHIP_TOKENS.uhd),
  uhd8k: fixed(CHIP_TOKENS.uhd8k),
  hevc: fixed(CHIP_TOKENS.hevc),
  hdr: fixed(CHIP_TOKENS.hdr),
  dolbyVisionOnly: fixed(CHIP_TOKENS.dolbyVisionOnly),
  dolbyVisionDualLayer: fixed(CHIP_TOKENS.dolbyVisionDualLayer),
} as const satisfies Record<keyof typeof CHIP_TOKENS, string>

// A music file's chips' fills, the same in every theme, on the picture's chips' ink.
export const AUDIO_CHIP_COLOURS = {
  [AUDIO_CHIP_TONES.flac]: fixed(AUDIO_CHIP_TOKENS.flac),
  [AUDIO_CHIP_TONES.alac]: fixed(AUDIO_CHIP_TOKENS.alac),
  [AUDIO_CHIP_TONES.wav]: fixed(AUDIO_CHIP_TOKENS.wav),
  [AUDIO_CHIP_TONES.mp3]: fixed(AUDIO_CHIP_TOKENS.mp3),
  [AUDIO_CHIP_TONES.aac]: fixed(AUDIO_CHIP_TOKENS.aac),
  [AUDIO_CHIP_TONES.bits1]: fixed(AUDIO_CHIP_TOKENS.bits1),
  [AUDIO_CHIP_TONES.bits8]: fixed(AUDIO_CHIP_TOKENS.bits8),
  [AUDIO_CHIP_TONES.bits16]: fixed(AUDIO_CHIP_TOKENS.bits16),
  [AUDIO_CHIP_TONES.bits24]: fixed(AUDIO_CHIP_TOKENS.bits24),
  [AUDIO_CHIP_TONES.bits32]: fixed(AUDIO_CHIP_TOKENS.bits32),
} as const satisfies Record<AudioChipHue, string>

// Each rating source's bar, the same in every theme.
export const RATING_COLOURS = {
  [RATING_SOURCES.letterboxd]: fixed(RATING_TOKENS.letterboxd),
  [RATING_SOURCES.imdb]: fixed(RATING_TOKENS.imdb),
  [RATING_SOURCES.metacritic]: fixed(RATING_TOKENS.metacritic),
  [RATING_SOURCES.tmdb]: fixed(RATING_TOKENS.tmdb),
} as const satisfies Record<RatingSource, string>

// A requested title's green check and its ink, the same in every theme.
export const REQUESTED_COLOURS = {
  fill: fixed(REQUESTED_TOKENS.fill),
  ink: fixed(REQUESTED_TOKENS.ink),
} as const satisfies Record<keyof typeof REQUESTED_TOKENS, string>

// The near black a studio's page draws its colour into, and the colour of a studio with none known.
export const STUDIO_COLOURS = {
  base: fixed(STUDIO_TOKENS.base),
  tint: fixed(STUDIO_TOKENS.tint),
} as const satisfies Record<keyof typeof STUDIO_TOKENS, string>

// The suspension banner's red and its words, the same in every theme.
export const SUSPENSION_COLOURS = {
  fill: fixed(SUSPENSION_TOKENS.fill),
  ink: fixed(SUSPENSION_TOKENS.ink),
} as const satisfies Record<keyof typeof SUSPENSION_TOKENS, string>

/**
 * A theme as the app wears it: its colours, the ones it wears over the video, and whether its
 * ground is light or dark, which picks the logo drawn for it and how the system draws over it.
 */
export type AppTheme = { id: ThemeId; palette: Palette; overPicture: Palette; tone: ThemeTone }

// A theme's colours, read from themes.scss through the built `themeTokens`, never copied.
const paletteOf = (id: ThemeId): Palette => {
  const { colour } = tokenReaderOf({ tokens: themeTokens[id] ?? {}, owner: READER })
  return {
    ground: colour(PALETTE_TOKENS.ground),
    deep: colour(PALETTE_TOKENS.deep),
    raised: colour(PALETTE_TOKENS.raised),
    line: colour(PALETTE_TOKENS.line),
    text: colour(PALETTE_TOKENS.text),
    muted: colour(PALETTE_TOKENS.muted),
    soft: colour(PALETTE_TOKENS.soft),
    accent: colour(PALETTE_TOKENS.accent),
    onAccent: colour(PALETTE_TOKENS.onAccent),
    quiet: colour(PALETTE_TOKENS.quiet),
    notice: colour(PALETTE_TOKENS.notice),
    good: colour(PALETTE_TOKENS.good),
    error: colour(PALETTE_TOKENS.error),
    track: colour(PALETTE_TOKENS.track),
    played: colour(PALETTE_TOKENS.played),
    live: colour(PALETTE_TOKENS.live),
  }
}

// `palette` over the video: the player's dark glass and on-picture text, the same in every theme.
const overPictureOf = (palette: Palette): Palette => ({
  ...palette,
  ground: fixed(OVER_PICTURE_TOKENS.ground),
  deep: fixed(OVER_PICTURE_TOKENS.deep),
  raised: fixed(OVER_PICTURE_TOKENS.raised),
  quiet: fixed(OVER_PICTURE_TOKENS.quiet),
  line: fixed(OVER_PICTURE_TOKENS.line),
  track: fixed(OVER_PICTURE_TOKENS.track),
  text: fixed(OVER_PICTURE_TOKENS.text),
  muted: fixed(OVER_PICTURE_TOKENS.muted),
  live: fixed(OVER_PICTURE_TOKENS.live),
})

type AppThemeForProps = { id: ThemeId; tone: ThemeTone }

const appThemeFor = ({ id, tone }: AppThemeForProps): AppTheme => {
  const palette = paletteOf(id)
  return { id, palette, overPicture: overPictureOf(palette), tone }
}

// Every theme the app can wear, made once as it loads, so each is the same object every time.
export const APP_THEMES: readonly AppTheme[] = THEMES.map(appThemeFor)

// Every id has its theme above; this is what `find` falls back on to say so to the compiler.
const DEFAULT_APP_THEME: AppTheme =
  APP_THEMES.find(({ id }) => id === DEFAULT_THEME) ??
  appThemeFor({ id: DEFAULT_THEME, tone: themeOf(DEFAULT_THEME).tone })

// The theme by its id, the same object for the same id.
export const appThemeOf = (id: ThemeId): AppTheme =>
  APP_THEMES.find((theme) => theme.id === id) ?? DEFAULT_APP_THEME

// The shared scale's lengths, in points, named as the web's custom properties are.
export const SIZES = {
  space0: size('--space-0'),
  space1: size('--space-1'),
  space2: size('--space-2'),
  space3: size('--space-3'),
  space4: size('--space-4'),
  space5: size('--space-5'),
  space6: size('--space-6'),
  space8: size('--space-8'),
  radiusSm: size('--radius-sm'),
  radius: size('--radius-md'),
  radiusLg: size('--radius-lg'),
  radiusPill: size('--radius-pill'),
  text3xs: size('--font-size-3xs'),
  text2xs: size('--font-size-2xs'),
  textXs: size('--font-size-xs'),
  textSm: size('--font-size-sm'),
  text: size('--font-size-md'),
  textLg: size('--font-size-lg'),
  textXl: size('--font-size-xl'),
  measure: size('--measure'),
  fieldHeight: size('--field-size'),
  controlLarge: size('--control-size-large'),
  cover: size('--cover-size'),
  // The line under a chosen tab, as thick as the web's.
  tabRule: size('--border-thick'),
  // The web's `--focus-ring` is `2px solid var(--color-bark)`, which React Native takes in parts.
  focusRing: size('--border-thick'),
  // The web's ring is read from a desk; from the sofa it is drawn twice as thick.
  tvFocusRing: size('--border-thick') * 2,
} as const

// A set of the shared scale's lengths: `SIZES`, or the TV layouts' sized to the screen.
export type Sizes = Record<keyof typeof SIZES, number>

// How faint a control is drawn while a finger holds it, and while it is turned off.
export const OPACITIES = { pressed: 0.6, disabled: 0.5 } as const

// A seek line's height under the thumb: a finger's, iOS's least target, though the line it draws is thin.
export const SEEK_LINE_HEIGHT = 44
