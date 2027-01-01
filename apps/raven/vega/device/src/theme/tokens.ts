// Raven's colours, as libs/raven/ui/src/styles/globals.scss names them, in React Native's terms.
export const COLOURS = {
  night: '#15201e',
  moss: '#2c3e3a',
  // A settings row under the remote: --color-moss-hi.
  mossHi: '#364a45',
  bark: '#e6e1d6',
  leaf: '#a8262f',
  onLeaf: '#ffffff',
  black: '#000000',
  // A requested title's check over its poster, and its tick: --color-picture-requested and --color-on-picture.
  requested: '#237a46',
  onPicture: '#f1ece2',
  lichen: '#9db0a8',
  // A small name over the page's own ground: --color-birch.
  birch: '#cfdcd2',
  // The word before a day still to come: --color-amber.
  amber: '#e3b45f',
  // The dot of a request that is neither going well nor waiting: --color-moss-line.
  mossLine: '#5d736c',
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
  // The drawer a setting's choices stand in: --color-canopy-hi.
  canopyHi: '#223430',
  // A panel's frame and the hairlines between its cells: --color-line-strong.
  line: 'rgba(230, 225, 214, 0.16)',
  // The hairlines between a card's rows: --color-line.
  hairline: 'rgba(230, 225, 214, 0.1)',
  // What a bar or a ring is drawn on before it fills: --color-track.
  track: 'rgba(230, 225, 214, 0.14)',
  // The glass a mark over the picture stands on: --color-picture-scrim.
  pictureGlass: 'rgba(10, 14, 13, 0.6)',
  // What dims the page behind the rating sheet, and the picture's foot under a seek: --color-scrim.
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

/**
 * The web's display face, `--font-display`, which every time in the player is set in. Vega OS
 * finds it as `assets/fonts/Young Serif.ttf`: the file is named as the family is, space and all.
 */
export const DISPLAY_FONT = 'Young Serif'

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

// The line the player draws while the remote seeks.
export const SEEK_LINE = 8

// A held key's film strip: the frame it is on, 16:9, its smaller neighbours and the space between.
export const FILM_STRIP = {
  middle: { width: 600, height: 338 },
  side: { width: 312, height: 176 },
  edge: 6,
  gap: 24,
} as const

// The rating sheet: its width, and the round minus and plus beside its number.
export const SHEET = { width: 820, stepper: 88, bar: 8 } as const

// What the player offers in its corner, clear of the foot it stands over.
export const OFFER = { width: 720, bottom: 220 } as const

/**
 * Settings, drawn for the screen's 1920 points: the list of sections, the rows beside it, each
 * with its control at the right, and the drawer a setting's choices stand in.
 */
export const SETTINGS = {
  page: { top: 48, side: 80, between: 72 },
  list: { width: 440, item: 62, inset: 22, radius: 12, label: 26, group: 20 },
  title: 40,
  group: { heading: 27, scope: 20, between: 40, inset: 28 },
  row: { height: 92, across: 24, label: 28, hint: 22, value: 26 },
  // The ring round what the remote is on.
  ring: 4,
  switch: { width: 84, height: 48, knob: 40 },
  button: { height: 64, label: 24 },
  picture: 112,
  drawer: { width: 820, across: 64 },
} as const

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

/**
 * Sign-in: the form's width, the panel's beside it, and how wide its QR code may be, read by a
 * phone from the sofa.
 */
export const SIGN_IN = { form: 380, panel: 340, qr: 210 } as const

// A poster's width on a shelf; its height keeps the 2:3 of a film poster.
export const POSTER = { width: 200, height: 300 } as const

// Someone a search found: their photo's circle, as wide as a shelf's poster.
export const PERSON_PHOTO = { width: 200, height: 200 } as const

// How far a poster's height grows while the remote is on it, inside the room a shelf keeps over its cards.
export const POSTER_GROWTH = 15

// A poster on Requests, on every one of its pages.
export const REQUEST_POSTER = { width: 232, height: 348 } as const

/**
 * What stands under a poster on Requests, whose lines are sized so four scores, each a quarter of
 * the card, are never cut. With its poster a card is 482 high, 588 with its notes and where its
 * request stands under them, two rows each.
 */
export const REQUEST_CARD = {
  gap: 9,
  name: { fontSize: 19.5, lineHeight: 25 },
  day: { fontSize: 17, lineHeight: 22 },
  // The word before the day.
  release: { fontSize: 14 },
  // The dot before where its request stands, and the room between the two.
  dot: { size: 9, gap: 7 },
  strip: {
    padding: 6,
    gap: 4,
    radius: 10,
    bar: 3,
    figure: { fontSize: 18, lineHeight: 20 },
    source: { fontSize: 13, lineHeight: 15 },
  },
} as const

// The posters of a shelf's own page on Requests: seven fill the screen's 1920 points between its edges.
export const POSTER_GRID = {
  columns: 7,
  across: 28,
  down: 34,
  // The bars that stand in for a card's name and line while it is read.
  bars: { height: 18, name: 180, line: 120 },
} as const

/**
 * A person's career timeline: how many films stand on each run of the line across the screen's
 * 1920 points between its edges, the width of each one's place, its poster, and how tall what
 * stands over the line is, a poster over two rows of its name and two of what they did.
 */
export const CAREER_LINE = {
  columns: 8,
  place: 224,
  poster: { width: 192, height: 288 },
  over: 404,
  rule: 3,
  words: { fontSize: 18, lineHeight: 24 },
} as const
