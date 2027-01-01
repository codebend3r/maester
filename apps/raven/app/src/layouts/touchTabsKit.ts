import { TOUCH_NAV_COPY } from '@/layouts/touchMenuKit'
import { APP_ROUTES } from '@/routes'

// The phone's tab bar's slots, in the bar's order: the web's phone bar's.
export const TOUCH_TABS = {
  home: 'home',
  binge: 'binge',
  favourites: 'favourites',
  libraries: 'libraries',
  more: 'more',
} as const

export type TouchTab = (typeof TOUCH_TABS)[keyof typeof TOUCH_TABS]

// What the tab bar and its More sheet say, on screen and aloud.
export const TOUCH_TABS_COPY = {
  bar: 'Pages',
  home: TOUCH_NAV_COPY.home,
  binge: TOUCH_NAV_COPY.binge,
  favourites: TOUCH_NAV_COPY.favourites,
  libraries: TOUCH_NAV_COPY.libraries,
  more: 'More',
  // The sheet itself, as a screen reader names it.
  moreSheet: 'More pages',
  closeMore: 'Close More',
  search: 'Search',
} as const

// How many tiles stand in each row of the More sheet.
export const MORE_COLUMNS = 3

// Where the addresses of any one library, and of any one section of Settings, begin.
const LIBRARY_PREFIX = APP_ROUTES.library.slice(0, APP_ROUTES.library.indexOf('['))
const SETTINGS_PREFIX = APP_ROUTES.settingsSection.slice(0, APP_ROUTES.settingsSection.indexOf('['))

// The tab each page lights; More stands for the pages only its sheet opens.
const TAB_OF_PAGE: ReadonlyMap<string, TouchTab> = new Map([
  [APP_ROUTES.home, TOUCH_TABS.home],
  [APP_ROUTES.binge, TOUCH_TABS.binge],
  [APP_ROUTES.favourites, TOUCH_TABS.favourites],
  [APP_ROUTES.libraries, TOUCH_TABS.libraries],
  [APP_ROUTES.continueWatching, TOUCH_TABS.more],
  [APP_ROUTES.comingSoon, TOUCH_TABS.more],
  [APP_ROUTES.search, TOUCH_TABS.more],
  [APP_ROUTES.studios, TOUCH_TABS.more],
  [APP_ROUTES.settings, TOUCH_TABS.more],
  [APP_ROUTES.downloads, TOUCH_TABS.more],
  [APP_ROUTES.streams, TOUCH_TABS.more],
])

type ActiveTabOfProps = { pathname: string; isMoreOpen: boolean }

/**
 * The tab lit for the page: More while its sheet is up, Libraries on any one library,
 * More on any section of Settings, the page's own tab where it has one, and none on a page no tab opens (an item, an album).
 */
export const activeTabOf = ({ pathname, isMoreOpen }: ActiveTabOfProps): TouchTab | null => {
  if (isMoreOpen) return TOUCH_TABS.more
  if (pathname.startsWith(LIBRARY_PREFIX)) return TOUCH_TABS.libraries
  if (pathname.startsWith(SETTINGS_PREFIX)) return TOUCH_TABS.more
  return TAB_OF_PAGE.get(pathname) ?? null
}
