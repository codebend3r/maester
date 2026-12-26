// app.config.ts reads these too, by relative path, so this module imports nothing.

// The colours each theme gives its own value in themes.scss, by what the screens paint with them.
export const PALETTE_TOKENS = {
  ground: '--color-night',
  deep: '--color-deep',
  raised: '--color-canopy',
  line: '--color-moss-line',
  text: '--color-bark',
  muted: '--color-lichen',
  soft: '--color-birch',
  accent: '--color-leaf',
  onAccent: '--color-on-leaf',
  quiet: '--color-moss',
  notice: '--color-amber',
  good: '--color-fern',
  error: '--color-leaf-bright',
  track: '--color-moss',
  played: '--color-leaf-bright',
  // Something going on right now: the pill saying who is streaming.
  live: '--color-fern',
} as const

/**
 * What the page's colours become over the video: the web player's own set (`Player.module.scss`,
 * its controls and its settings menu), from globals.scss and the same in every theme. A chip, a
 * plate, a list or a page drawn over the picture is dark glass with on-picture text whatever the
 * page wears; the played line and the rest stay the theme's, as the web's `--color-leaf-bright`.
 */
export const OVER_PICTURE_TOKENS = {
  ground: '--color-stage',
  deep: '--color-stage',
  raised: '--color-picture-glass',
  quiet: '--color-picture-glass',
  line: '--color-bark-faint',
  track: '--color-bark-faint',
  text: '--color-on-picture',
  muted: '--color-on-picture-soft',
  live: '--color-fern',
} as const satisfies Partial<Record<keyof typeof PALETTE_TOKENS, string>>

/**
 * The fills of the picture's chips, from globals.scss and the same in every theme, as the web's
 * `ResolutionChip` wears them: each resolution tier its own, HEVC sky, any high range rose, Dolby
 * Vision profile 5 a warning's orange, all with the same dark ink. SD and any other codec stay
 * on the theme's raised ground.
 */
export const CHIP_TOKENS = {
  ink: '--color-resolution-ink',
  p320: '--color-resolution-320',
  p480: '--color-resolution-480',
  p720: '--color-resolution-720',
  p1080: '--color-resolution-1080',
  uhd: '--color-resolution-4k',
  uhd8k: '--color-resolution-8k',
  hevc: '--color-codec-hevc',
  hdr: '--color-range-hdr',
  dolbyVisionOnly: '--color-range-dv5',
  dolbyVisionDualLayer: '--color-range-dv7',
} as const

/**
 * A music file's chips' fills, from globals.scss and the same in every theme, as the web's
 * `AudioChip` wears them: one for each of the five commonest formats and bit depths, on the
 * picture's chips' ink. Any other format or depth keeps the theme's raised ground, as SD does.
 */
export const AUDIO_CHIP_TOKENS = {
  flac: '--color-audio-flac',
  alac: '--color-audio-alac',
  wav: '--color-audio-wav',
  mp3: '--color-audio-mp3',
  aac: '--color-audio-aac',
  bits1: '--color-audio-1-bit',
  bits8: '--color-audio-8-bit',
  bits16: '--color-audio-16-bit',
  bits24: '--color-audio-24-bit',
  bits32: '--color-audio-32-bit',
} as const

// A requested title's check over its poster, green in every theme, as the web's Coming soon card wears it.
export const REQUESTED_TOKENS = {
  fill: '--color-picture-requested',
  ink: '--color-on-picture',
} as const

// What a studio's page draws its own colour into, and the colour of a studio with none known, the same in every theme.
export const STUDIO_TOKENS = {
  base: '--color-studio-base',
  tint: '--color-studio-tint',
} as const

// The suspension banner's fill and words, red in every theme.
export const SUSPENSION_TOKENS = {
  fill: '--color-suspension',
  ink: '--color-on-suspension',
} as const

// Each rating source's colour, from globals.scss and the same in every theme, as the web's ratings panel wears them.
export const RATING_TOKENS = {
  letterboxd: '--color-score-letterboxd',
  imdb: '--color-score-imdb',
  metacritic: '--color-score-metacritic',
  tmdb: '--color-score-tmdb',
} as const
