/**
 * Wren's scales on the phone, the tablet and the web, in points: the spacing, the radii and each
 * entry of the type scale's size and line height. The phone and tablet apps' `wrenTokens.ts`
 * paints with them as they are; the web's `_tokens.scss` is generated from them, a point a
 * sixteenth of a rem and a radius in px.
 */

export const WREN_SPACE = { s1: 4, s2: 8, s3: 12, s4: 16, s5: 20, s6: 24, s8: 32, s10: 40 } as const

export const WREN_RADIUS = {
  xs: 6,
  thumb: 8,
  sm: 10,
  item: 12,
  md: 14,
  lg: 16,
  // Now Playing's large cover.
  art: 18,
  // Home's Continue listening card.
  feature: 20,
  xl: 26,
  sheet: 28,
  pill: 999,
} as const

// A type scale entry's size and the height of its line.
type TypeStep = { fontSize: number; lineHeight: number }

// The type scale's sizes; the entries that share one (meta's strong, the action label, the active tab) read it.
export const WREN_TYPE_SCALE = {
  largeTitle: { fontSize: 34, lineHeight: 40 },
  tabletTitle: { fontSize: 38, lineHeight: 44 },
  albumTitle: { fontSize: 26, lineHeight: 32 },
  artistName: { fontSize: 44, lineHeight: 50 },
  lyric: { fontSize: 27, lineHeight: 35 },
  playerArtist: { fontSize: 17, lineHeight: 22 },
  compactTitle: { fontSize: 17, lineHeight: 22 },
  paneTitle: { fontSize: 18, lineHeight: 24 },
  control: { fontSize: 13, lineHeight: 18 },
  emptyTitle: { fontSize: 24, lineHeight: 30 },
  dialogTitle: { fontSize: 23, lineHeight: 29 },
  section: { fontSize: 20, lineHeight: 26 },
  rowTitle: { fontSize: 16, lineHeight: 21 },
  rowLarge: { fontSize: 17, lineHeight: 21 },
  link: { fontSize: 15, lineHeight: 21 },
  cardTitle: { fontSize: 20, lineHeight: 26 },
  rowStrong: { fontSize: 15, lineHeight: 20 },
  button: { fontSize: 15, lineHeight: 20 },
  body: { fontSize: 15, lineHeight: 22 },
  input: { fontSize: 16, lineHeight: 21 },
  meta: { fontSize: 13, lineHeight: 18 },
  tileTitle: { fontSize: 14, lineHeight: 19 },
  tileAlbum: { fontSize: 17, lineHeight: 22 },
  tileArtist: { fontSize: 14, lineHeight: 19 },
  time: { fontSize: 14, lineHeight: 18 },
  small: { fontSize: 12, lineHeight: 16 },
  overline: { fontSize: 12, lineHeight: 16 },
  tab: { fontSize: 11, lineHeight: 14 },
} as const satisfies Record<string, TypeStep>
