// Raven's colours, as libs/raven/ui/src/styles/globals.scss names them, in React Native's terms.
export const COLOURS = {
  night: '#15201e',
  moss: '#2c3e3a',
  bark: '#e6e1d6',
  barkFaint: 'rgba(241, 236, 226, 0.22)',
  leaf: '#a8262f',
  onLeaf: '#ffffff',
  black: '#000000',
} as const

// The spacing scale in points, sized for a television watched from the sofa.
export const SPACE = {
  small: 8,
  medium: 16,
  large: 32,
  edge: 64,
} as const

export const FONT_SIZES = {
  body: 22,
  title: 32,
  hero: 48,
} as const

export const RADII = {
  card: 8,
} as const

// A poster's width on a shelf; its height keeps the 2:3 of a film poster.
export const POSTER = { width: 200, height: 300 } as const
