import { WREN_PAGE_SEGMENTS } from '@raven/wren'
import { WREN_SCREENS } from '@raven/wren-native/headless'

/**
 * What surrounds the screen showing: nothing on sign-in and Now Playing, the tab bar on a tab
 * and on the pages music is browsed on, or the mini player alone on any other page.
 */
export const CHROMES = { bare: 'bare', tabs: 'tabs', page: 'page' } as const

export type Chrome = (typeof CHROMES)[keyof typeof CHROMES]

// The screens drawn alone: sign-in, and Now Playing, which is the player opened up.
const BARE_SCREENS: ReadonlySet<string> = new Set([WREN_SCREENS.signIn, WREN_SCREENS.nowPlaying])

// The screens over the tab bar: the tabs, and an album's, an artist's, a playlist's and a category's pages.
const TABBED_SCREENS: ReadonlySet<string> = new Set([
  WREN_SCREENS.tabs,
  ...Object.values(WREN_PAGE_SEGMENTS),
])

type ChromeOfProps = { screen: string }

// The chrome around a screen, by its route's first segment.
export const chromeOf = ({ screen }: ChromeOfProps): Chrome => {
  if (BARE_SCREENS.has(screen)) return CHROMES.bare
  if (TABBED_SCREENS.has(screen)) return CHROMES.tabs
  return CHROMES.page
}
