import { describe, expect, it } from 'bun:test'

import { WREN_SCREENS, WREN_TABS } from '@raven/wren-native/headless'
import { ROOT_SCREEN, type ScreensState, tabStateOf } from '@/shell/tabState'

const TABS_ON_SEARCH = {
  name: WREN_SCREENS.tabs,
  state: { index: 2, routes: Object.values(WREN_TABS).map((name) => ({ name })) },
}

type StackOfProps = { over: readonly string[] }

// The router's state with the tabs on Search, with the screens of `over` pushed over them in turn.
const stackOf = ({ over }: StackOfProps): ScreensState => ({
  index: 0,
  routes: [
    {
      name: ROOT_SCREEN,
      state: {
        index: over.length,
        routes: [TABS_ON_SEARCH, ...over.map((name) => ({ name }))],
      },
    },
  ],
})

describe('tabStateOf', () => {
  it('reads the tab showing, and keeps it under the pages opened from it', () => {
    expect(tabStateOf({ root: stackOf({ over: [] }), isCovered: true })).toEqual({
      hasBar: true,
      tab: WREN_TABS.search,
      hasPage: false,
    })
    const pages = [WREN_SCREENS.artist, WREN_SCREENS.album]
    expect(tabStateOf({ root: stackOf({ over: pages }), isCovered: true })).toEqual({
      hasBar: true,
      tab: WREN_TABS.search,
      hasPage: true,
    })
  })

  it('stays under Now Playing where that covers it, and goes where it does not', () => {
    const root = stackOf({ over: [WREN_SCREENS.album, WREN_SCREENS.nowPlaying] })
    expect(tabStateOf({ root, isCovered: true }).hasBar).toBe(true)
    expect(tabStateOf({ root, isCovered: false }).hasBar).toBe(false)
  })

  it('reads the tab the tabs were opened on before their navigator says', () => {
    const tabs = { name: WREN_SCREENS.tabs, params: { screen: WREN_TABS.settings } }
    expect(tabStateOf({ root: { routes: [tabs] }, isCovered: true }).tab).toBe(WREN_TABS.settings)
  })

  it("is Library's on a page with no tabs under it, and gone on sign-in", () => {
    const page = { routes: [{ name: WREN_SCREENS.album }] }
    expect(tabStateOf({ root: page, isCovered: true })).toEqual({
      hasBar: true,
      tab: WREN_TABS.library,
      hasPage: true,
    })
    const signIn = { routes: [{ name: WREN_SCREENS.signIn }] }
    expect(tabStateOf({ root: signIn, isCovered: true }).hasBar).toBe(false)
  })
})
