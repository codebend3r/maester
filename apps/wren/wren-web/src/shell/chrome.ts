import { WREN_PAGE_SEGMENTS } from '@raven/wren'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { WREN_ROUTES } from '@/routes'
import { TABS } from '@/shell/places'

/**
 * What surrounds the page showing: nothing on sign-in and Now Playing, the tab bar on a tab
 * and on the pages music is browsed on, or the page chrome, without it, on any other. The wide
 * layout draws its sidebar and player bar around both of the last two.
 */
export const CHROMES = { bare: 'bare', tabs: 'tabs', page: 'page' } as const

export type Chrome = (typeof CHROMES)[keyof typeof CHROMES]

// The pages drawn alone: sign-in, and Now Playing, which is the player opened up.
const BARE_PATHS: ReadonlySet<string> = new Set([WREN_ROUTES.signIn, WREN_ROUTES.nowPlaying])

// The four tabs: Home, Library, Search and Settings.
const TAB_PATHS: ReadonlySet<string> = new Set(TABS.map(({ path }) => path))

// A path as the routes name it: with no slash at its end, but for Home's own.
const trimmed = (pathname: string): string => pathname.replace(/(?<=.)\/+$/, '')

// The first segment of the pages music is browsed on: an album, an artist, a playlist, a category.
const BROWSED_SEGMENTS: ReadonlySet<string> = new Set(Object.values(WREN_PAGE_SEGMENTS))

const isBrowsed = (path: string): boolean => BROWSED_SEGMENTS.has(path.split('/')[1] ?? '')

type ChromeOfProps = { pathname: string }

// The chrome around a page, by its path.
export const chromeOf = ({ pathname }: ChromeOfProps): Chrome => {
  const path = trimmed(pathname)
  if (BARE_PATHS.has(path)) return CHROMES.bare
  if (TAB_PATHS.has(path) || isBrowsed(path)) return CHROMES.tabs
  return CHROMES.page
}

// The path showing now, as the routes and the places name it.
export const useShownPath = (): string => trimmed(useLocation().pathname)

/**
 * The path of the tab showing, or the last one shown while a page opened from it does; Library's
 * on a page opened by its address.
 */
export const useTabPath = (): string => {
  const path = useShownPath()
  const [last, setLast] = useState<string>(WREN_ROUTES.library)
  const shown = TAB_PATHS.has(path) ? path : last
  if (shown !== last) setLast(shown)
  return shown
}

// The chrome around the page showing now.
export const useChrome = (): Chrome => chromeOf({ pathname: useShownPath() })
