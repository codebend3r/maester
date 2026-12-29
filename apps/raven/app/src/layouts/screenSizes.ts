/**
 * The breakpoints in points: a window whose shorter side reaches 600 is a tablet's, Android's
 * sw600dp rule, so an iPad mini (744) and every iPad window held full screen stay tablets while
 * the largest phone held sideways (under 450 tall) stays a phone; from the web's 64rem across a
 * tablet's window is wide, where the web's cards grow again.
 */
export const BREAKPOINTS = { tablet: 600, wide: 64 * 16 } as const

/**
 * What a window is laid out as: a phone's, a tablet's, or a tablet's wide enough for the web's
 * widest cards.
 */
export const SCREEN_CLASSES = { phone: 'phone', tablet: 'tablet', wide: 'wide' } as const

export type ScreenClass = (typeof SCREEN_CLASSES)[keyof typeof SCREEN_CLASSES]

type WindowSize = { width: number; height: number }

/**
 * The one rule every touch layout reads: a window whose shorter side reaches 600 points is a
 * tablet's, so a phone held sideways, however wide, is still a phone, and a tablet's window from
 * the web's 64rem across is wide.
 */
export const screenClassOf = ({ width, height }: WindowSize): ScreenClass => {
  if (Math.min(width, height) < BREAKPOINTS.tablet) return SCREEN_CLASSES.phone
  return width >= BREAKPOINTS.wide ? SCREEN_CLASSES.wide : SCREEN_CLASSES.tablet
}

// Whether a window lies sideways, where a form has room for its aside beside it.
export const isSideways = ({ width, height }: WindowSize): boolean => width > height

// Whether a window is a tablet's, wide or not.
export const isTabletClass = (screenClass: ScreenClass): boolean =>
  screenClass !== SCREEN_CLASSES.phone
