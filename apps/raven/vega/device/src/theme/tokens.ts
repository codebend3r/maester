// Raven's colours, as libs/raven/ui/src/styles/globals.scss names them, in React Native's terms.
export const COLOURS = {
  night: '#15201e',
  moss: '#2c3e3a',
  bark: '#e6e1d6',
  barkFaint: 'rgba(241, 236, 226, 0.22)',
  leaf: '#a8262f',
  onLeaf: '#ffffff',
  black: '#000000',
  // A requested title's check over its poster, and its tick: --color-picture-requested and --color-on-picture.
  requested: '#237a46',
  onPicture: '#f1ece2',
  lichen: '#9db0a8',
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
  hero: 48,
} as const

export const RADII = {
  card: 8,
  pill: 999,
} as const

// The requested check in a poster's corner, sized to be read from the sofa.
export const CHECK = { size: 40, inset: 12 } as const

// A poster's width on a shelf; its height keeps the 2:3 of a film poster.
export const POSTER = { width: 200, height: 300 } as const
