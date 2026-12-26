// Raven's colours, as libs/raven/ui/src/styles/globals.scss names them, in React Native's terms.
export const COLOURS = {
  night: '#15201e',
  moss: '#2c3e3a',
  bark: '#e6e1d6',
  leaf: '#a8262f',
  onLeaf: '#ffffff',
  black: '#000000',
  // A requested title's check over its poster, and its tick: --color-picture-requested and --color-on-picture.
  requested: '#237a46',
  onPicture: '#f1ece2',
  lichen: '#9db0a8',
  // Who is streaming: --color-fern for the dot, and the pill's wash and edge, 12% and 38% of it.
  fern: '#8fcf9f',
  fernWash: 'rgba(143, 207, 159, 0.12)',
  fernEdge: 'rgba(143, 207, 159, 0.38)',
  // The quiet ink of a mark that is off: --color-lichen-faint.
  lichenFaint: 'rgba(241, 236, 226, 0.45)',
  // A thin mark that is on, its ring or its word: --color-leaf-bright.
  leafBright: '#d8414a',
  // The ground of a panel and of the rating sheet: --color-canopy.
  canopy: '#1c2b28',
  // A panel's frame and the hairlines between its cells: --color-line-strong.
  line: 'rgba(230, 225, 214, 0.16)',
  // What a bar or a ring is drawn on before it fills: --color-track.
  track: 'rgba(230, 225, 214, 0.14)',
  // What dims the page behind the rating sheet: --color-scrim.
  scrim: 'rgba(0, 0, 0, 0.55)',
} as const

// Each review source's own colour along its score's bar: the --color-score-* tokens.
export const SCORE_COLOURS = {
  metacritic: '#c79bf2',
  letterboxd: '#5fd68a',
  imdb: '#f2c230',
  tmdb: '#5cc8f0',
} as const

// The spacing scale in points, sized for a television watched from the sofa.
export const SPACE = {
  small: 8,
  medium: 16,
  large: 32,
  edge: 64,
} as const

export const FONT_SIZES = {
  small: 18,
  body: 22,
  title: 32,
  // A score's figure in its panel.
  figure: 40,
  hero: 48,
  // The number the rating sheet is for.
  display: 96,
} as const

export const RADII = {
  card: 8,
  panel: 16,
  pill: 999,
} as const

// The two panels on a title's page: a cell's height, its narrowest width, and a score bar's and the frame's thickness.
export const PANEL = { height: 132, cellWidth: 150, bar: 4, frame: 1 } as const

// The rings a title's page draws: the viewer's rating in its cell, and a video's progress beside its percentage.
export const RINGS = {
  rating: { size: 60, thickness: 4 },
  progress: { size: 26, thickness: 4 },
} as const

// The picture beside a title on its page: an episode's still, 16:9, or a film's poster, 2:3.
export const PAGE_PICTURES = {
  still: { width: 480, height: 270 },
  poster: { width: 320, height: 480 },
} as const

// The progress line along the foot of a title's picture.
export const PICTURE_BAR = 8

// The rating sheet: its width, and the round minus and plus beside its number.
export const SHEET = { width: 820, stepper: 88, bar: 8 } as const

// The requested check in a poster's corner, sized to be read from the sofa.
export const CHECK = { size: 40, inset: 12 } as const

/**
 * Who is streaming: the pill's height, its edge and its dot, the round count beside Streams, and
 * a stream's card on its page, two across the screen's 1920 points, with its poster.
 */
export const STREAMING = {
  pill: 56,
  edge: 2,
  dot: 12,
  count: 32,
  card: 880,
  picture: { width: 114, height: 171 },
} as const

// A poster's width on a shelf; its height keeps the 2:3 of a film poster.
export const POSTER = { width: 200, height: 300 } as const
