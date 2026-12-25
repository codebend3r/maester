import { isRecord } from '@raven/core'
import { WREN_SCREENS, WREN_TABS } from '@raven/wren-native/headless'

import { CHROMES, chromeOf } from '@/shell/chrome'

export type WrenTab = (typeof WREN_TABS)[keyof typeof WREN_TABS]

const TAB_NAMES: ReadonlySet<string> = new Set(Object.values(WREN_TABS))

export const isWrenTab = (name: unknown): name is WrenTab =>
  typeof name === 'string' && TAB_NAMES.has(name)

// What the bar reads of a navigator: the screens it holds, and which of them shows.
export type ScreensState = { index?: number; routes: readonly ScreenRoute[] }

type ScreenRoute = { name: string; params?: object; state?: ScreensState }

// The screen in front, the last one where the navigator has not said yet.
const frontOf = ({ index, routes }: ScreensState): ScreenRoute | undefined =>
  routes[index ?? routes.length - 1]

// The tab a tabs screen is on: what its navigator says, else the one it was opened on.
const tabOf = ({ params, state }: ScreenRoute): WrenTab => {
  const name = state === undefined ? undefined : frontOf(state)?.name
  if (isWrenTab(name)) return name
  return isRecord(params) && isWrenTab(params.screen) ? params.screen : WREN_TABS.home
}

/**
 * expo-router's own navigator, which holds the root layout as its one screen, by the name the
 * router gives that screen.
 */
export const ROOT_SCREEN = '__root'

// Wren's own screens: the root layout's stack, inside the router's navigator once it says.
const stackIn = (root: ScreensState): ScreensState =>
  root.routes.find(({ name }) => name === ROOT_SCREEN)?.state ?? root

type TabStateOfProps = {
  // The router's root state.
  root: ScreensState
  /**
   * Whether Now Playing rises over the bar as a sheet of its own, as on iOS, so the bar stays
   * where the screen under it has it rather than going as the sheet comes up.
   */
  isCovered: boolean
}

export type TabState = {
  // Whether the bar shows under the screen in front.
  hasBar: boolean
  // The tab showing, or the one the page in front was opened from.
  tab: WrenTab
  // Whether a page lies over the tabs, for a press on a tab to put away.
  hasPage: boolean
}

/**
 * Where the tab bar stands, by the router's root state. A page opened by its address, with no
 * tabs under it, is Library's.
 */
export const tabStateOf = ({ root, isCovered }: TabStateOfProps): TabState => {
  const stack = stackIn(root)
  const upToFront = stack.routes.slice(0, (stack.index ?? stack.routes.length - 1) + 1)
  const front = upToFront.findLast(({ name }) => !(isCovered && name === WREN_SCREENS.nowPlaying))
  const tabs = upToFront.findLast(({ name }) => name === WREN_SCREENS.tabs)
  const [screen = ''] = (front?.name ?? '').split('/')
  return {
    hasBar: chromeOf({ screen }) === CHROMES.tabs,
    tab: tabs === undefined ? WREN_TABS.library : tabOf(tabs),
    hasPage: front?.name !== WREN_SCREENS.tabs,
  }
}
