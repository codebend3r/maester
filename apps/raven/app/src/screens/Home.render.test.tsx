import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  ACCOUNT_RPCS,
  AUTH_HEADERS,
  type FetchLike,
  SERVER_COOKIES,
  THEMES,
  THEME_MODES,
  THEME_TONES,
  isRecord,
  isString,
  themeOf,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import { bumpCookieVersion } from '@raven/native/headless'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { ActionSheetIOS, StyleSheet } from 'react-native'

import { CARD_MENU_COPY } from '@/cardMenu/menuOptions'
import { DOWNLOAD_COPY } from '@/downloads/copy'
import type { Picture } from '@/queries/cards'
import { clearOnServerSwitch } from '@/queries/serverCache'
import { TOUCH_NAV_COPY } from '@/layouts/touchMenuKit'
import type * as DevicePlatform from '@/platform/devicePlatform'
import { DEVICE_KINDS, type DeviceKind } from '@/platform/platform'
import { APP_ROUTES, APP_ROUTE_PARAMS, searchHrefOf } from '@/routes'
import { Home } from '@/screens/Home'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { useDeviceTone } from '@/stores/deviceTone'
import { useTouchMenu } from '@/stores/touchMenu'
import { SIZES } from '@/theme/appTheme'
import { useAccountSession } from '@/account/session'
import {
  type AccountData,
  accountDataOf,
  accountFetchOf,
  signInTestAccount,
} from '@/test/accountData'
import { cardButtons } from '@/test/shelfToggles'
import { useLibraryViews } from '@/stores/libraryViews'
import { FILMS, NAS, OTHER, SERIES, SHELVED, SHELVED_LIBRARIES, homeApi } from '@/test/homeServer'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { createScreenClient, renderScreen } from '@/test/renderScreen'

const mockPush = jest.fn()
const NAV_LABELS: ReadonlySet<string | undefined> = new Set([
  TOUCH_NAV_COPY.menu,
  TOUCH_NAV_COPY.theme,
  TOUCH_NAV_COPY.runSearch,
])

// The cards on the page: its buttons but the header's.
const cardsOnPage = () =>
  cardButtons().filter((button) => !NAV_LABELS.has(button.props.accessibilityLabel))
// The width of each card on the page, once its shelf's row is read.
const cardWidths = () =>
  cardsOnPage().map((card) => StyleSheet.flatten(card.props.style)?.width ?? null)
const mockApi = jest.fn(homeApi)
const mockCookies = jest.fn<() => Record<string, string>>(() => ({}))
// The first light theme, which the default is not.
const LIGHT_THEME = THEMES.find((theme) => theme.tone !== themeOf(DEFAULT_APP_PREFS.theme).tone)
const PHONE_WIDTH = 390
const mockWindowWidth = jest.fn(() => PHONE_WIDTH)

const mockDeviceKind = jest.fn<() => DeviceKind>(() => DEVICE_KINDS.iphone)

let mockAccount: AccountData = accountDataOf()
// Every address the account's fetch was asked for, so a test can wait for the pins to be read.
const mockAccountAsks: string[] = []
const mockAccountFetch: FetchLike = (url, init) => {
  mockAccountAsks.push(url)
  return accountFetchOf(mockAccount)(url, init)
}

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush }),
}))
jest.mock('@/platform/devicePlatform', () => ({
  ...jest.requireActual<typeof DevicePlatform>('@/platform/devicePlatform'),
  deviceKind: () => mockDeviceKind(),
}))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWindowWidth(), height: 844, scale: 3, fontScale: 1 }),
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  openFetch: ((url, init) => mockAccountFetch(url, init)) satisfies FetchLike,
  apiFor: ({ server }: ApiForProps) => mockApi(server),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => mockCookies(), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

const renderHome = async () => renderScreen({ ui: <Home /> })

describe('Home on a phone or tablet', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    jest.clearAllMocks()
    useTouchMenu.setState({ isOpen: false })
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    useDeviceTone.setState({ tone: THEME_TONES.dark })
    mockCookies.mockReturnValue({})
    mockWindowWidth.mockReturnValue(PHONE_WIDTH)
    mockDeviceKind.mockReturnValue(DEVICE_KINDS.iphone)
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    mockAccount = accountDataOf()
    useAccountSession.setState({ session: null })
  })

  it('shows Continue watching, then a shelf for each library while the account pinned none here', async () => {
    await renderHome()
    expect(await screen.findByRole('header', { name: 'Continue watching' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Films' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Series' })).toBeTruthy()
  })

  it('reads only the shelves on or near the screen, and the next ones as the page scrolls to them', async () => {
    const asked: number[] = []
    mockApi.mockImplementation((server) => {
      const api = homeApi(server)
      return {
        ...api,
        getHomeRow: async (query: Parameters<typeof api.getHomeRow>[0]) => {
          asked.push(query.libraryId)
          return api.getHomeRow(query)
        },
      }
    })
    useActiveServer.setState({ servers: [SHELVED], activeId: SHELVED.id })
    await renderHome()
    expect(await screen.findByRole('header', { name: 'Shelf 2' })).toBeTruthy()
    const [first, second] = SHELVED_LIBRARIES
    if (first === undefined || second === undefined) throw new Error('Too few libraries')
    // Continue watching and two shelves fill the first screen; the rest are neither drawn nor read.
    await waitFor(() => expect(asked).toEqual([first.id, second.id]))
    expect(screen.queryByRole('header', { name: 'Shelf 3' })).toBeNull()

    const [page] = screen.container.queryAll(
      (node) => typeof node.props.onScroll === 'function' && node.props.horizontal !== true,
    )
    if (page === undefined) throw new Error('No page to scroll')
    // A screen 800 high over 5000 of shelves: far from their end until scrolled down near it.
    await fireEvent(page, NATIVE_EVENTS.contentSizeChange, PHONE_WIDTH, 5000)
    await fireEvent(page, NATIVE_EVENTS.layout, {
      nativeEvent: { layout: { x: 0, y: 0, width: PHONE_WIDTH, height: 800 } },
    })
    expect(asked).toEqual([first.id, second.id])
    await fireEvent(page, NATIVE_EVENTS.scroll, {
      nativeEvent: { contentOffset: { x: 0, y: 3600 } },
    })
    expect(await screen.findByRole('header', { name: 'Shelf 3' })).toBeTruthy()
    // The window grows by two shelves, read once each, and the last is still far below.
    await waitFor(() => expect(asked).toEqual(SHELVED_LIBRARIES.slice(0, 4).map(({ id }) => id)))
  })

  it('opens each library shelf on what it gained last, and turns one to its newest releases', async () => {
    useLibraryViews.setState({ choices: {} })
    await renderHome()
    const toggle = await screen.findByRole('button', {
      name: 'Films: Recently added. Show newly released',
    })
    // The toggle comes with the library list, before every shelf's row has arrived.
    await waitFor(() =>
      expect(cardsOnPage().map((card) => card.props.accessibilityLabel)).toEqual([
        'Busboys',
        'Busboys',
        'Night Train',
        'Severance',
      ]),
    )
    await fireEvent.press(toggle)
    expect(
      await screen.findByRole('button', { name: 'Films: Newly released. Show recently added' }),
    ).toBeTruthy()
    await waitFor(() =>
      expect(cardsOnPage().map((card) => card.props.accessibilityLabel)).toEqual([
        'Busboys',
        'Night Train',
        'Busboys',
        'Severance',
      ]),
    )
    // The other shelf keeps its own order, and its toggle says so.
    expect(
      screen.getByRole('button', { name: 'Series: Recently added. Show newly released' }),
    ).toBeTruthy()
    useLibraryViews.setState({ choices: {} })
  })

  it("follows the account's pins on the server in use, leaving out the others' shelves", async () => {
    mockAccount.pins = [
      { serverId: NAS.id, libraryId: SERIES.id, pinnedAt: '1' },
      // A pin on another server chooses nothing here.
      { serverId: OTHER.id, libraryId: FILMS.id, pinnedAt: '2' },
    ]
    signInTestAccount()
    await renderHome()
    expect(await screen.findByRole('header', { name: 'Series' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Films' })).toBeNull())
    expect(screen.getByRole('header', { name: 'Continue watching' })).toBeTruthy()
  })

  it("leaves out the owner's pin on a library this server does not list for the viewer", async () => {
    // Library 99 is the owner's locked one, which the server leaves out of a member's list.
    mockAccount.pins = [{ serverId: NAS.id, libraryId: 99, pinnedAt: '1' }]
    mockAccountAsks.length = 0
    signInTestAccount()
    await renderHome()
    await waitFor(() =>
      expect(mockAccountAsks.some((url) => url.includes(ACCOUNT_RPCS.myPins))).toBe(true),
    )
    await act(async () => {})
    expect(await screen.findByRole('header', { name: 'Series' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Films' })).toBeTruthy()
  })

  it('names every card by its title', async () => {
    await renderHome()
    await waitFor(() =>
      expect(cardsOnPage().map((card) => card.props.accessibilityLabel)).toEqual([
        'Busboys',
        'Busboys',
        'Night Train',
        'Severance',
      ]),
    )
  })

  it('opens the item a card is for', async () => {
    await renderHome()
    await fireEvent.press(await screen.findByRole('button', { name: 'Severance' }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.item,
      params: { [APP_ROUTE_PARAMS.id]: '4' },
    })
  })

  it("offers a held show its Download, its marks and Binge on the system's sheet", async () => {
    const offered: { title: string | undefined; options: string[] }[] = []
    jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation((options, done) => {
      offered.push({ title: options.title, options: options.options })
      done(options.cancelButtonIndex ?? 0)
    })
    await renderHome()
    await fireEvent(await screen.findByRole('button', { name: 'Severance' }), 'longPress')
    await waitFor(() => expect(offered).toHaveLength(1))
    expect(offered).toEqual([
      {
        title: 'Severance',
        options: [
          DOWNLOAD_COPY.downloadAll('Severance'),
          CARD_MENU_COPY.markWatched,
          CARD_MENU_COPY.addFavourite,
          CARD_MENU_COPY.addBinge,
          'Cancel',
        ],
      },
    ])
    expect(mockPush).not.toHaveBeenCalled()
  })

  it("opens a library from its shelf's title, as the web's shelf heading links to it", async () => {
    await renderHome()
    await fireEvent.press(await screen.findByRole('link', { name: 'See all in Films' }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.library,
      params: { [APP_ROUTE_PARAMS.id]: '1' },
    })
    expect(screen.queryByRole('link', { name: 'See all in Continue watching' })).toBeNull()
  })

  it('shows the search as a field with a button that runs it, and no search button of its own', async () => {
    await renderHome()
    await screen.findByRole('header', { name: 'Films' })
    expect(screen.getByLabelText('Search every library')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Search every library' })).toBeNull()
    await fireEvent.changeText(screen.getByLabelText('Search every library'), ' dune ')
    expect(mockPush).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole('button', { name: TOUCH_NAV_COPY.runSearch }))
    expect(mockPush).toHaveBeenCalledWith(searchHrefOf('dune'))
    expect(screen.getByLabelText('Search every library').props.value).toBe('')
  })

  it("runs the search at once on the keyboard's Search key", async () => {
    await renderHome()
    await screen.findByRole('header', { name: 'Films' })
    await fireEvent.changeText(screen.getByLabelText('Search every library'), 'dune')
    await fireEvent(screen.getByLabelText('Search every library'), NATIVE_EVENTS.submitEditing, {
      nativeEvent: { text: 'dune' },
    })
    expect(mockPush).toHaveBeenCalledWith(searchHrefOf('dune'))
  })

  it('draws the field in large type', async () => {
    await renderHome()
    await screen.findByRole('header', { name: 'Films' })
    const field = screen.getByLabelText('Search every library')
    expect(StyleSheet.flatten(field.props.style)?.fontSize).toBe(SIZES.textXl)
  })

  it('has no menu button on an iPhone, which moves by its tab bar', async () => {
    await renderHome()
    await screen.findByRole('header', { name: 'Films' })
    expect(screen.queryByRole('button', { name: TOUCH_NAV_COPY.menu })).toBeNull()
  })

  it('opens the side menu from the menu button on an iPad, with no Home button on Home itself', async () => {
    mockDeviceKind.mockReturnValue(DEVICE_KINDS.ipad)
    await renderHome()
    await screen.findByRole('header', { name: 'Films' })
    expect(screen.queryByRole('button', { name: TOUCH_NAV_COPY.home })).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: TOUCH_NAV_COPY.menu }))
    expect(useTouchMenu.getState().isOpen).toBe(true)
  })

  it("swaps the theme from the header's button and wears it at once", async () => {
    const asked: string[][] = []
    jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation((options, done) => {
      asked.push(options.options)
      done(options.options.indexOf(LIGHT_THEME?.name ?? ''))
    })
    await renderHome()
    await screen.findByRole('header', { name: 'Films' })
    await fireEvent.press(screen.getByRole('button', { name: TOUCH_NAV_COPY.theme }))
    expect(asked).toEqual([[...THEMES.map((theme) => theme.name), 'Cancel']])
    expect(useAppPrefs.getState().theme).toBe(LIGHT_THEME?.id)
  })

  it("swaps the theme for the device's scheme while matching the device", async () => {
    const titles: string[] = []
    jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation((options, done) => {
      titles.push(options.title ?? '')
      done(options.options.indexOf('Banana'))
    })
    useAppPrefs.setState({ themeMode: THEME_MODES.system })
    useDeviceTone.setState({ tone: THEME_TONES.light })
    await renderHome()
    await screen.findByRole('header', { name: 'Films' })
    await fireEvent.press(screen.getByRole('button', { name: TOUCH_NAV_COPY.theme }))
    expect(titles).toEqual(['Theme when light'])
    expect(useAppPrefs.getState()).toMatchObject({
      theme: DEFAULT_APP_PREFS.theme,
      lightTheme: 'banana',
      darkTheme: DEFAULT_APP_PREFS.darkTheme,
    })
  })

  it('draws Continue watching across the page, then posters as wide as their shape asks', async () => {
    await renderHome()
    // Continue watching is one stacked column on a phone, as wide as the page less its margins.
    await waitFor(() =>
      expect(cardWidths()).toEqual([PHONE_WIDTH - SIZES.space3 * 2, 128, 128, 128]),
    )
  })

  it('draws Continue watching in two columns and the posters larger on a tablet', async () => {
    mockWindowWidth.mockReturnValue(1024)
    await renderHome()
    // Continue watching is two columns on a tablet.
    await waitFor(() =>
      expect(cardWidths()).toEqual([(1024 - SIZES.space3 * 3) / 2, 168, 168, 168]),
    )
  })

  it('asks for no focus on a touch screen', async () => {
    await renderHome()
    await screen.findByRole('header', { name: 'Films' })
    const cards = cardsOnPage()
    expect(cards.some((card) => card.props.hasTVPreferredFocus === true)).toBe(false)
  })

  it("shows the new server's shelves on a switch, never the old one's", async () => {
    const client = createScreenClient()
    const stop = clearOnServerSwitch({ client, store: useActiveServer })
    useActiveServer.setState({ servers: [NAS, OTHER] })
    await renderScreen({ ui: <Home />, client })
    await screen.findByRole('header', { name: 'Films' })

    await act(async () => useActiveServer.setState({ activeId: OTHER.id }))
    expect(screen.queryByRole('header', { name: 'Films' })).toBeNull()
    expect(await screen.findByRole('header', { name: 'Cartoons' })).toBeTruthy()
    expect(screen.queryByRole('header', { name: 'Continue watching' })).toBeNull()
    expect(await screen.findByText('Nothing here yet.')).toBeTruthy()
    stop()
  })

  it('sends the new cookie with every picture after an unlock, and retries one that failed', async () => {
    await renderHome()
    await waitFor(() => expect(pictures()).toHaveLength(4))
    expect(pictures().map(({ headers }) => headers)).toEqual([{}, {}, {}, {}])

    const refuseFirst = async () => {
      const [first] = screen.container.queryAll((node) => isPicture(node.props.source))
      if (first === undefined) throw new Error('No picture')
      await fireEvent(first, NATIVE_EVENTS.error)
    }
    // The width it was asked for at, then the picture as it comes.
    await refuseFirst()
    expect(pictures()).toHaveLength(4)
    await refuseFirst()
    expect(pictures()).toHaveLength(3)

    mockCookies.mockReturnValue({ [SERVER_COOKIES.unlock]: 'u.2' })
    await act(async () => bumpCookieVersion())
    await waitFor(() => expect(pictures()).toHaveLength(4))
    expect(pictures().map(({ headers }) => headers)).toEqual(
      Array.from({ length: 4 }, () => ({ [AUTH_HEADERS.cookie]: 'raven_unlock=u.2' })),
    )
  })
})

const isPicture = (value: unknown): value is Picture =>
  isRecord(value) && isString(value.uri) && isRecord(value.headers)

// The sources of the pictures on screen, as `Image` was handed them.
const pictures = (): Picture[] =>
  screen.container
    .queryAll((node) => isPicture(node.props.source))
    .flatMap((node) => {
      const source: unknown = node.props.source
      return isPicture(source) ? [source] : []
    })
