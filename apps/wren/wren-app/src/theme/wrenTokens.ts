/**
 * Wren's design tokens, from the redesign handoff's `design/redesign/tokens/tokens.json`: the two
 * faces, the type scale, radii, spacing and fixed sizes. The palettes are `@raven/wren`'s
 * (`WREN_PALETTES`), which every Wren shares, and so are the spacing, the radii and the type
 * scale's sizes (`WREN_SPACE`, `WREN_RADIUS`, `WREN_TYPE_SCALE`), which the web's tokens are made
 * from. app.config.ts reads this file by relative path, so it imports no `@/` module.
 */

import { WREN_RADIUS, WREN_SPACE, WREN_TYPE_SCALE } from '@raven/wren'

/**
 * The faces, by PostScript name. The files in `assets/fonts` carry the same names, so the name is
 * the family on both platforms: iOS finds a face by its PostScript name, and Android by its file.
 * Each weight is its own family, so no style ever sets `fontWeight`.
 */
export const FONTS = {
  display: 'YoungSerif-Regular',
  body: 'InstrumentSans-Regular',
  bodyMedium: 'InstrumentSans-Medium',
  bodySemiBold: 'InstrumentSans-SemiBold',
} as const

// The font files app.config.ts embeds, one per face.
export const FONT_FILES = Object.values(FONTS).map((face) => `./assets/fonts/${face}.ttf`)

// The type scale: Young Serif for identity, Instrument Sans for everything else.
export const TYPE = {
  largeTitle: { fontFamily: FONTS.display, ...WREN_TYPE_SCALE.largeTitle },
  tabletTitle: { fontFamily: FONTS.display, ...WREN_TYPE_SCALE.tabletTitle },
  albumTitle: { fontFamily: FONTS.display, ...WREN_TYPE_SCALE.albumTitle },
  artistName: { fontFamily: FONTS.display, ...WREN_TYPE_SCALE.artistName },
  lyric: { fontFamily: FONTS.display, ...WREN_TYPE_SCALE.lyric },
  // Now Playing's artist link, and the compact head's title.
  playerArtist: { fontFamily: FONTS.body, ...WREN_TYPE_SCALE.playerArtist },
  compactTitle: { fontFamily: FONTS.bodySemiBold, ...WREN_TYPE_SCALE.compactTitle },
  paneTitle: { fontFamily: FONTS.bodySemiBold, ...WREN_TYPE_SCALE.paneTitle },
  // Now Playing's bottom bar: the Output pill's words.
  control: { fontFamily: FONTS.bodyMedium, ...WREN_TYPE_SCALE.control },
  emptyTitle: { fontFamily: FONTS.display, ...WREN_TYPE_SCALE.emptyTitle },
  dialogTitle: { fontFamily: FONTS.display, ...WREN_TYPE_SCALE.dialogTitle },
  section: { fontFamily: FONTS.bodySemiBold, ...WREN_TYPE_SCALE.section, letterSpacing: -0.3 },
  rowTitle: { fontFamily: FONTS.bodyMedium, ...WREN_TYPE_SCALE.rowTitle },
  // Library's categories and an album's artist links.
  rowLarge: { fontFamily: FONTS.bodyMedium, ...WREN_TYPE_SCALE.rowLarge },
  // A link in words beside a heading or in a card: See all, Clear, Manage.
  link: { fontFamily: FONTS.bodyMedium, ...WREN_TYPE_SCALE.link },
  // Continue listening's album title on a phone.
  cardTitle: { fontFamily: FONTS.display, ...WREN_TYPE_SCALE.cardTitle },
  rowStrong: { fontFamily: FONTS.bodySemiBold, ...WREN_TYPE_SCALE.rowStrong },
  button: { fontFamily: FONTS.bodySemiBold, ...WREN_TYPE_SCALE.button },
  body: { fontFamily: FONTS.body, ...WREN_TYPE_SCALE.body },
  input: { fontFamily: FONTS.body, ...WREN_TYPE_SCALE.input },
  meta: { fontFamily: FONTS.body, ...WREN_TYPE_SCALE.meta },
  metaStrong: { fontFamily: FONTS.bodySemiBold, ...WREN_TYPE_SCALE.meta },
  tileTitle: { fontFamily: FONTS.bodySemiBold, ...WREN_TYPE_SCALE.tileTitle },
  // An album's or a playlist's name on its tile.
  tileAlbum: { fontFamily: FONTS.display, ...WREN_TYPE_SCALE.tileAlbum },
  // The line under it, the artists: a step over meta, and bold.
  tileArtist: { fontFamily: FONTS.bodySemiBold, ...WREN_TYPE_SCALE.tileArtist },
  time: { fontFamily: FONTS.body, ...WREN_TYPE_SCALE.time, fontVariant: ['tabular-nums'] },
  small: { fontFamily: FONTS.body, ...WREN_TYPE_SCALE.small, fontVariant: ['tabular-nums'] },
  // The word under an album's or a playlist's action on a phone.
  actionLabel: {
    fontFamily: FONTS.bodyMedium,
    ...WREN_TYPE_SCALE.small,
    fontVariant: ['tabular-nums'],
  },
  overline: {
    fontFamily: FONTS.bodySemiBold,
    ...WREN_TYPE_SCALE.overline,
    letterSpacing: 0.72,
    textTransform: 'uppercase',
  },
  tab: { fontFamily: FONTS.bodyMedium, ...WREN_TYPE_SCALE.tab },
  tabActive: { fontFamily: FONTS.bodySemiBold, ...WREN_TYPE_SCALE.tab },
} as const

export const RADIUS = WREN_RADIUS

export const SPACE = WREN_SPACE

/**
 * The shadows, the web's `--shadow-*`: how far each falls, how soft it is, and Android's
 * elevation for it.
 */
export const SHADOWS = {
  card: { offsetY: 8, radius: 20, elevation: 8 },
  raised: { offsetY: 24, radius: 32, elevation: 16 },
  segment: { offsetY: 1, radius: 1, elevation: 0 },
} as const

export type Shadow = (typeof SHADOWS)[keyof typeof SHADOWS]

// The kit's fixed sizes, in points: its controls, rows, icons, art and lines.
export const SIZE = {
  touchTarget: 44,
  loadingMark: 18,
  // A line of words in a list's stand-ins while it loads.
  skeletonLine: 14,
  button: 48,
  buttonLarge: 52,
  field: 52,
  searchField: 46,
  searchFieldCompact: 42,
  // A list's search beside its title, on a phone held sideways.
  sidewaysSearch: 240,
  row: 60,
  navRow: 56,
  artistRow: 64,
  tabBar: 84,
  miniPlayer: 60,
  gutter: 20,
  icon: 22,
  smallIcon: 18,
  navIcon: 20,
  largeIcon: 26,
  emptyIcon: 34,
  check: 16,
  stroke: 1.75,
  activeStroke: 2,
  hairline: 1,
  // The dot of its colour that leads a format's chip.
  chipDot: 6,
  focusRing: 2,
  progressLine: 2,
  smallButton: 36,
  playButton: 44,
  // The player bar's Play and Pause.
  playBar: 60,
  segment: 30,
  segmentInset: 3,
  segmentGap: 2,
  chip: 34,
  statusChip: 32,
  statusDot: 8,
  iconTile: 32,
  dialogIcon: 48,
  dialog: 360,
  dialogInset: 28,
  emptyTile: 80,
  emptyMeasure: 300,
  rowGap: 14,
  rowArt: 44,
  trackNumber: 24,
  avatar: 48,
  // An artist's card in Artists' grid: the least width a column is given, and its photo.
  artistCard: 256,
  artistPhoto: 80,
  miniArt: 40,
  // The letter held on the A to Z rail, drawn large beside it.
  railBubble: 72,
  // One of the tiles across the top of a held cover's sheet.
  actionTile: 92,
  sheetArt: 52,
  // An album tile on a shelf that scrolls sideways: Home's Recently added and Search's albums.
  shelfTile: 148,
  // Albums' tile at each of its cover sizes, the web's `--size-cover-*`.
  coverExtraSmall: 96,
  coverSmall: 128,
  coverMedium: 160,
  coverLarge: 224,
  coverExtraLarge: 288,
  floatInset: 10,
  tabPillWidth: 52,
  tabPillHeight: 30,
  grabberWidth: 40,
  grabberHeight: 5,
  lockup: 34,
  scrubTrack: 5,
  scrubThumb: 14,
  equalizer: 14,
  equalizerBar: 3,
  equalizerGap: 2,
  equalizerRadius: 2,
} as const

// The tablet's shell: the sidebar, its rail, the player bar and the pages' margins.
export const SHELL_SIZES = {
  tabletSidebar: 256,
  // The rail's padding and its rows' on both sides of an icon: four `SPACE.s3` and `SIZE.navIcon`.
  tabletRail: 68,
  sidebarItem: 42,
  // The rail's dot while something downloads, its ring included, and how far it leaves its icon.
  busyDot: 13,
  busyDotRing: 2,
  busyDotOverhang: 4,
  tabletPlayerBar: 84,
  barArt: 52,
  // The player bar's middle: its transport over its scrubber.
  scrubber: 420,
  // The same on an upright tablet, which leaves the song and the buttons their room.
  uprightScrubber: 232,
  tabletPadTop: 36,
  tabletPadSide: 40,
} as const

// Now Playing: its gutter, covers, transport, columns and Up next's head.
export const PLAYER_SIZES = {
  gutter: 28,
  art: 334,
  // The most a tablet's player column grows, so a wide screen keeps the controls together.
  column: 420,
  compactArt: 56,
  playLarge: 76,
  playCompact: 64,
  playQueue: 60,
  transportButton: 56,
  transportSmall: 48,
  toggleCircle: 40,
  upNextHeadTop: 6,
  upNextHeadBottom: 10,
} as const

// Search: its Browse tiles, the top result's art and the artists' circles.
export const SEARCH_SIZES = {
  browseTile: 84,
  topResultArt: 64,
  artistCircle: 76,
  artistCircleItem: 88,
} as const

// An album's, an artist's and a playlist's pages.
export const DETAIL_SIZES = {
  // The left column of a tablet's album or playlist: its cover, title and actions.
  tabletColumn: 300,
  cover: 236,
  // The cover on a phone held sideways, which fits under the page's nav.
  sidewaysCover: 200,
  tabletCover: 300,
  hero: 360,
  tabletHero: 400,
  // How far an artist's wide hero blurs the copy of the photo behind it; the web's `$backdrop-blur`.
  heroBlur: 48,
  // The room the about needs beside the photo before it shows, so its lines never crowd; the web's `$about-room`.
  heroAboutRoom: 352,
  // How tall Add to playlist's list grows before it scrolls: six rows.
  playlistList: 360,
} as const

// Home: the Continue listening card's art on each layout.
export const HOME_SIZES = {
  continueArt: 96,
  tabletContinueArt: 132,
} as const

// Settings' theme picker: a theme's small picture of itself, its parts, and a slot's dots.
export const THEME_SIZES = {
  // How tall a tile's picture of its theme is.
  preview: 72,
  // A line of the picture: its title's and its meta's.
  bar: 6,
  pillWidth: 44,
  pillHeight: 14,
  // One of the three colours a slot shows of its theme.
  dot: 18,
  // The disc the picked tile's check sits in.
  check: 20,
} as const

// Sign-in, from the handoff's P01 and T01.
export const SIGN_IN_SIZES = {
  // The phone's mark, 76 wide.
  mark: 76,
  // The tablet's large mark, at most 300 wide.
  heroMark: 300,
  // The tablet's lockup, 44 tall.
  lockup: 44,
  // How wide the tablet's form grows.
  formWidth: 400,
  // How wide the tablet's tagline runs.
  taglineWidth: 420,
  // The side of the code a tablet shows a phone, at most.
  qr: 280,
  // How far apart the code's letters stand.
  codeTracking: 4,
  // The tablet's Night panel's inset, and how far below the status bar the phone's mark sits.
  inset: 56,
} as const

// How a screen lays itself out: a phone's one column, or a tablet's wider one.
export const FORM_FACTORS = { phone: 'phone', tablet: 'tablet' } as const

export type FormFactor = (typeof FORM_FACTORS)[keyof typeof FORM_FACTORS]

/**
 * How a phone is held. Sideways it is about twice as wide as upright and half as tall, so what an
 * upright phone stacks goes side by side.
 */
export const PHONE_HOLDS = { upright: 'upright', sideways: 'sideways' } as const

export type PhoneHold = (typeof PHONE_HOLDS)[keyof typeof PHONE_HOLDS]

// The tablet layout starts where the screen's shortest side reaches this width.
export const BREAKPOINTS = { tablet: 744 } as const

/**
 * How faint a control is drawn while a finger holds it and while it is turned off, how faint a
 * lyric line is once sung, and the faintest a list's stand-ins breathe to while it is read.
 */
export const OPACITIES = { pressed: 0.85, disabled: 0.4, sung: 0.55, breathe: 0.5 } as const

// How long a sheet or Now Playing takes to rise, a tile to lift, the mark to turn and a stand-in to breathe, in milliseconds.
export const MOTION = { sheet: 320, tile: 160, spin: 800, breathe: 1400 } as const
