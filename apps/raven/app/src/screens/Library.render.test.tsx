import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  APP_CLIENT_CALLS,
  type HistoryEntry,
  type Library as LibraryRecord,
  LIBRARY_VIEWS,
  LIBRARY_VIEW_LABELS,
  LISTING_PAGE,
  MEDIA_SORTS,
  type PosterEntry,
  type Saga,
  SEARCH_DELAY_MS,
  SORT_FIELD_LABELS,
  listingPageQuery,
  sortFieldsFor,
  STUDIOS_COPY,
  type Studio,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import { ActionSheetIOS, FlatList, StyleSheet } from 'react-native'

import type * as DevicePlatform from '@/platform/devicePlatform'
import { DEVICE_KINDS, type DeviceKind } from '@/platform/platform'
import { LIBRARY_PAGES } from '@/libraryPages'
import { APP_ROUTE_PARAMS, APP_ROUTES } from '@/routes'
import { Library } from '@/screens/Library'
import { LIBRARY_COPY } from '@/screens/copy'
import { useActiveServer } from '@/stores/activeServer'
import { useLibraryViews } from '@/stores/libraryViews'
import { FILMS, NAS, SERIES } from '@/test/homeServer'
import {
  ARCHIVE,
  ARCHIVE_PER_LETTER,
  BUSBOYS_FINISHED,
  FILM_SEARCHES,
  GROUPED_FILMS,
  NIGHT_SAGA,
  NIGHT_TRAIN,
  archiveTitleAt,
  libraryApi,
  libraryPath,
  pagePath,
} from '@/test/libraryServer'
import { FILMS_BEACON, FILMS_STUDIOS, HARBOUR, STUDIOS } from '@/test/studioServer'
import { heldAnswer } from '@/test/heldAnswer'
import { keyboardTapsAbove, renderScreen } from '@/test/renderScreen'
import { linesHeightOf } from '@/layouts/textHeights'
import { SIZES } from '@/theme/appTheme'
import { NATIVE_EVENTS } from '@/test/nativeEvents'

type RenderedNode = { type?: unknown; children?: readonly unknown[] }

const isRenderedNode = (value: unknown): value is RenderedNode =>
  typeof value === 'object' && value !== null

// How many drawings (react-native-svg's views) sit in `node`'s rendered tree.
const drawingsIn = (node: unknown): number =>
  !isRenderedNode(node)
    ? 0
    : (node.type === 'RNSVGSvgView' ? 1 : 0) +
      (node.children ?? []).reduce<number>((sum, child) => sum + drawingsIn(child), 0)

const mockPush = jest.fn()
const mockSetParams = jest.fn()
const mockFontScale = jest.fn(() => 1)
// How wide the window stands: a phone, an iPad upright, and an iPad held sideways.
const WIDTHS = { phone: 390, upright: 834, sideways: 1194 } as const
const mockWidth = jest.fn<() => number>(() => WIDTHS.phone)
const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.id]: String(FILMS.id),
}))
/**
 * What the server heard, the libraries it answers with in place of its own, and what its
 * answers wait on, per test.
 */
const mockServer: {
  requests: string[]
  libraries: LibraryRecord[]
  sagas: Saga[]
  favourites: PosterEntry[]
  finished: HistoryEntry[]
  studios: Studio[]
  reads: (path: string) => Promise<void>
} = {
  requests: [],
  libraries: [],
  sagas: [NIGHT_SAGA],
  studios: [],
  favourites: [],
  finished: [],
  reads: async () => undefined,
}
const mockApi = jest.fn((_server: AppServer) =>
  libraryApi({
    record: (path) => {
      mockServer.requests = [...mockServer.requests, path]
    },
    libraries: () => mockServer.libraries,
    sagas: () => mockServer.sagas,
    favourites: () => mockServer.favourites,
    finished: () => mockServer.finished,
    studios: () => ({ every: STUDIOS, films: mockServer.studios }),
    reads: (path) => mockServer.reads(path),
  }),
)

const mockDeviceKind = jest.fn<() => DeviceKind>(() => DEVICE_KINDS.iphone)

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({
    push: mockPush,
    setParams: mockSetParams,
    back: jest.fn(),
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => mockParams(),
}))
jest.mock('@/platform/devicePlatform', () => ({
  ...jest.requireActual<typeof DevicePlatform>('@/platform/devicePlatform'),
  deviceKind: () => mockDeviceKind(),
}))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth(), height: 844, scale: 3, fontScale: mockFontScale() }),
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: ({ server }: ApiForProps) => mockApi(server),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

const { getMediaIndex, getShowIndex, listMedia, listMediaPage } = APP_CLIENT_CALLS

// How tall the row holding `card` stands: the nearest of its parents with a set height.
const rowHeightOf = (card: ReturnType<typeof screen.getByRole>): unknown => {
  const heightOf = (node: typeof card | null): unknown => {
    if (node === null) return undefined
    return StyleSheet.flatten(node.props.style)?.height ?? heightOf(node.parent)
  }
  return heightOf(card.parent)
}

type SheetsProps = { answer: string | null }

// The sheets the screen asked for, and the option each was answered with by `answer`.
const sheets = ({ answer }: SheetsProps) => {
  const asked: { title: string; options: string[] }[] = []
  jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation((options, done) => {
    asked.push({ title: options.title ?? '', options: options.options })
    const chosen = answer === null ? -1 : options.options.indexOf(answer)
    done(chosen === -1 ? (options.cancelButtonIndex ?? 0) : chosen)
  })
  return asked
}

// The titles of the cards on screen, in order.
const cardTitles = (titles: readonly string[]): string[] =>
  screen
    .getAllByRole('button')
    .map((card) => card.props.accessibilityLabel)
    .filter((label) => titles.includes(label))

const FILM_TITLES = ['Ashfall Gate', 'Busboys', 'Night Train'] as const

// How each of a library's controls' spoken label starts.
const CONTROL_LABEL = /^(Section: |Show (?!search)|Shuffle |Sort: |Order: |View: |Group by: |Lock )/

// The library's controls by their spoken labels, in the order they stand.
const controlLabels = (): string[] =>
  screen
    .getAllByRole('button')
    .map((chip) => chip.props.accessibilityLabel)
    .filter((label) => typeof label === 'string' && CONTROL_LABEL.test(label))

// Whether anything on the screen scrolls sideways.
const scrollsSideways = (): boolean =>
  screen.container.queryAll((node) => !!node.props.horizontal).length > 0

// An iPad upright, or one sharing the screen: the pages as pills, and the toolbar's tools as themselves.
const standUpright = () => mockWidth.mockReturnValue(WIDTHS.upright)

type RenderLibraryProps = { id: number | string; query?: string }

const renderLibrary = async ({ id, query }: RenderLibraryProps) => {
  mockParams.mockReturnValue({
    [APP_ROUTE_PARAMS.id]: String(id),
    ...(query === undefined ? {} : { [APP_ROUTE_PARAMS.query]: query }),
  })
  return renderScreen({ ui: <Library /> })
}

const SEARCH_FILMS = 'Search Films'

// The searches of Films' listing the server heard, each read through the listing's index.
const filmSearches = (): string[] =>
  mockServer.requests.filter(
    (path) =>
      path.startsWith(libraryPath({ call: getMediaIndex, library: FILMS })) &&
      path.includes(`${APP_ROUTE_PARAMS.query}=`),
  )

// Where each page of the long library the server was asked for starts, in the order asked.
const archivePagesAsked = (): number[] =>
  mockServer.requests
    .filter((path) => path.startsWith(`${libraryPath({ call: listMediaPage, library: ARCHIVE })}?`))
    .map((path) => listingPageQuery.decode(queryOf(path)).offset)

// The query a request's path carries.
const queryOf = (path: string): string => path.split('?')[1] ?? ''

// Whether a request read a library's whole listing.
const readsWhole = (path: string): boolean =>
  [FILMS, ARCHIVE].some((library) =>
    path.startsWith(`${libraryPath({ call: listMedia, library })}?`),
  )

// The long library by title in its list view, a card a row on a phone.
const listArchive = () =>
  useLibraryViews.setState({
    choices: {
      [`${NAS.id}/${ARCHIVE.id}`]: { sort: MEDIA_SORTS.title, view: LIBRARY_VIEWS.list },
    },
  })

type ViewRowsProps = { first: number; last: number }

// Tells the grid's list that the rows from `first` to `last` are in view, as a scroll would.
const viewRows = async ({ first, last }: ViewRowsProps) => {
  const [list] = screen.container.queryAll(
    (node) => typeof node.props.onViewableItemsChanged === 'function',
  )
  const viewableItems = Array.from({ length: last - first + 1 }, (_, at) => ({
    index: first + at,
    isViewable: true,
    item: null,
    key: String(first + at),
  }))
  await act(async () => {
    list?.props.onViewableItemsChanged({ viewableItems, changed: [] })
  })
}

// Types `text` into Films' search box one key at a time, as a keyboard reports it.
const typeSearch = async (text: string) => {
  const field = screen.getByLabelText(SEARCH_FILMS)
  await [...text].reduce(async (typed, _, index) => {
    await typed
    await fireEvent.changeText(field, text.slice(0, index + 1))
  }, Promise.resolve())
}

const pause = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms)
  })
}

describe('Library on a phone or tablet', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    jest.clearAllMocks()
    mockServer.requests = []
    mockServer.libraries = []
    mockServer.sagas = [NIGHT_SAGA]
    mockServer.studios = []
    mockServer.favourites = []
    mockServer.finished = []
    mockServer.reads = async () => undefined
    mockFontScale.mockReturnValue(1)
    mockWidth.mockReturnValue(WIDTHS.phone)
    mockDeviceKind.mockReturnValue(DEVICE_KINDS.iphone)
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    useLibraryViews.setState({
      choices: {
        [`${NAS.id}/${FILMS.id}`]: { sort: MEDIA_SORTS.title },
        [`${NAS.id}/${SERIES.id}`]: { sort: MEDIA_SORTS.title },
      },
    })
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('has no Studios page while the server lists no studio in the library', async () => {
    standUpright()
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    expect(
      screen.queryByRole('button', { name: LIBRARY_COPY.showPage(STUDIOS_COPY.title) }),
    ).toBeNull()
  })

  it("lists the studios of its own titles on a page of their own, and opens one on this library's", async () => {
    standUpright()
    mockServer.studios = FILMS_STUDIOS
    await renderLibrary({ id: FILMS.id })
    await fireEvent.press(
      await screen.findByRole('button', { name: LIBRARY_COPY.showPage(STUDIOS_COPY.title) }),
    )

    // Counted by what this library holds of it, not by every library's titles.
    const beacon = await screen.findByRole('button', { name: `${FILMS_BEACON.name}, 2 movies` })
    expect(screen.getByRole('header', { name: FILMS.name })).toBeTruthy()
    expect(screen.getByText('2 studios')).toBeTruthy()
    await fireEvent.press(beacon)
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.studio,
      params: {
        [APP_ROUTE_PARAMS.studioKey]: FILMS_BEACON.key,
        [APP_ROUTE_PARAMS.library]: String(FILMS.id),
      },
    })
  })

  it('opens on its studios when the address asks for them, and lets go of that on another page', async () => {
    standUpright()
    mockServer.studios = FILMS_STUDIOS
    mockParams.mockReturnValue({
      [APP_ROUTE_PARAMS.id]: String(FILMS.id),
      [APP_ROUTE_PARAMS.page]: LIBRARY_PAGES.studios,
    })
    await renderScreen({ ui: <Library /> })
    expect(await screen.findByRole('button', { name: `${HARBOUR.name}, 2 movies` })).toBeTruthy()

    await fireEvent.press(
      screen.getByRole('button', { name: LIBRARY_COPY.showPage(LIBRARY_COPY.favourites) }),
    )
    expect(mockSetParams).toHaveBeenCalledWith({ [APP_ROUTE_PARAMS.page]: '' })
  })

  it('opens on all of it when the address asks for studios it has none of', async () => {
    standUpright()
    mockParams.mockReturnValue({
      [APP_ROUTE_PARAMS.id]: String(FILMS.id),
      [APP_ROUTE_PARAMS.page]: LIBRARY_PAGES.studios,
    })
    await renderScreen({ ui: <Library /> })
    expect(await screen.findByRole('button', { name: 'Night Train' })).toBeTruthy()
  })

  it('opens without a device preference on the best rated first', async () => {
    standUpright()
    useLibraryViews.setState({ choices: {} })
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    expect(cardTitles(FILM_TITLES)).toEqual(['Busboys', 'Night Train', 'Ashfall Gate'])
    expect(mockServer.requests).toContain(
      libraryPath({ call: getMediaIndex, library: FILMS, sort: MEDIA_SORTS.ratingHigh }),
    )
    expect(mockServer.requests).toContain(
      pagePath({ call: listMediaPage, library: FILMS, sort: MEDIA_SORTS.ratingHigh, offset: 0 }),
    )
    expect(mockServer.requests.some((path) => path.includes('/media?'))).toBe(false)
    expect(screen.getByRole('button', { name: 'Sort: Rating' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Order: Highest first' })).toBeTruthy()
  })

  it("honours this device's chosen title sort", async () => {
    standUpright()
    await renderLibrary({ id: FILMS.id })

    expect(await screen.findByRole('header', { name: 'Films' })).toBeTruthy()
    await screen.findByRole('button', { name: 'Night Train' })
    expect(cardTitles(FILM_TITLES)).toEqual(['Ashfall Gate', 'Busboys', 'Night Train'])
    expect(mockServer.requests).toContain(
      libraryPath({ call: getMediaIndex, library: FILMS, sort: MEDIA_SORTS.title }),
    )
    expect(screen.getByRole('button', { name: 'Sort: Title' })).toBeTruthy()
    expect(screen.getByRole('button', { name: `View: ${LIBRARY_VIEW_LABELS.grid}` })).toBeTruthy()
  })

  describe('on a phone', () => {
    it('keeps its controls to one row: the section picker, the sort naming its field, then its order and View as icons', async () => {
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      expect(controlLabels()).toEqual([
        'Shuffle Films',
        'Section: All',
        'Sort: Title',
        'Order: A to Z',
        `View: ${LIBRARY_VIEW_LABELS.grid}`,
      ])
      const picker = screen.getByRole('button', { name: 'Section: All' })
      expect(within(picker).getByText('All')).toBeTruthy()
      expect(within(picker).getByText(String(FILMS.itemCount))).toBeTruthy()
      expect(StyleSheet.flatten(picker.props.style)?.flex).toBe(1)
      const iconOnly = [
        screen.getByRole('button', { name: 'Shuffle Films' }),
        screen.getByRole('button', { name: 'Order: A to Z' }),
        screen.getByRole('button', { name: `View: ${LIBRARY_VIEW_LABELS.grid}` }),
      ]
      iconOnly.forEach((button) => {
        expect(drawingsIn(button)).toBe(1)
        expect(within(button).queryAllByText(/./)).toEqual([])
      })
      expect(
        within(screen.getByRole('button', { name: 'Sort: Title' })).getByText('Title'),
      ).toBeTruthy()
      expect(scrollsSideways()).toBe(false)
    })

    it('says what the library holds under its name, over the controls', async () => {
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })
      expect(screen.getByRole('header', { name: 'Films' })).toBeTruthy()
      expect(screen.getByText(`${FILMS.itemCount} videos`)).toBeTruthy()
    })

    it('lists every section in the picker, the open one ticked, and opens the one chosen', async () => {
      const asked = sheets({ answer: LIBRARY_COPY.favourites })
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Section: All' }))
      expect(asked).toEqual([
        {
          title: 'Section',
          options: [
            `✓ All, ${FILMS.itemCount}`,
            'In progress, 0',
            'Favourites',
            'Sagas',
            'Finished',
            'Cancel',
          ],
        },
      ])
      expect(await screen.findByText(LIBRARY_COPY.favouritesEmpty('Films'))).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Section: Favourites' })).toBeTruthy()
    })

    it("lists only the sort's fields in its sheet, never the order", async () => {
      const asked = sheets({ answer: 'Cancel' })
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Sort: Title' }))
      expect(asked).toEqual([
        {
          title: 'Sort',
          options: [
            ...sortFieldsFor(FILMS.settings.kind).map((field) =>
              field === 'title' ? `✓ ${SORT_FIELD_LABELS[field]}` : SORT_FIELD_LABELS[field],
            ),
            'Cancel',
          ],
        },
      ])
    })

    it('turns the order round from a button of its own, beside the sort', async () => {
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Order: A to Z' }))
      expect(await screen.findByRole('button', { name: 'Order: Z to A' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Sort: Title' })).toBeTruthy()
      expect(useLibraryViews.getState().choices[`${NAS.id}/${FILMS.id}`]).toEqual({
        sort: MEDIA_SORTS.titleDesc,
      })
    })

    it('lists the views in one sheet, and under them the groupings once grouped', async () => {
      const asked = sheets({ answer: LIBRARY_VIEW_LABELS.grouped })
      mockServer.libraries = [GROUPED_FILMS]
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'View: Grid' }))
      expect(asked[0]).toEqual({
        title: 'View',
        options: ['✓ Grid', 'List', 'Tiles', 'Grouped', 'Cancel'],
      })
      const grouped = await screen.findByRole('button', { name: 'View: Grouped, Resolution' })
      expect(screen.queryByRole('button', { name: /^Group by: / })).toBeNull()

      await fireEvent.press(grouped)
      expect(asked[1]!.options).toEqual([
        'Grid',
        'List',
        'Tiles',
        '✓ Grouped',
        '✓ Group by Resolution',
        'Group by Video codec',
        'Group by Month added',
        'Cancel',
      ])
    })

    it('keeps the search box behind a button in the top row', async () => {
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })
      expect(screen.queryByLabelText(SEARCH_FILMS)).toBeNull()

      const show = screen.getByRole('button', { name: 'Show search' })
      expect(show.props.accessibilityState).toEqual({ expanded: false })
      await fireEvent.press(show)
      expect(screen.getByLabelText(SEARCH_FILMS)).toBeTruthy()

      await fireEvent.press(screen.getByRole('button', { name: 'Hide search' }))
      expect(screen.queryByLabelText(SEARCH_FILMS)).toBeNull()
    })

    it('offers no search button on a section that has no search', async () => {
      sheets({ answer: LIBRARY_COPY.favourites })
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })
      await fireEvent.press(screen.getByRole('button', { name: 'Section: All' }))
      await screen.findByText(LIBRARY_COPY.favouritesEmpty('Films'))
      expect(screen.queryByRole('button', { name: 'Show search' })).toBeNull()
    })
  })

  describe('on an iPad upright', () => {
    it('draws the sections as equal pills that wrap, the open one filled, and no rail', async () => {
      standUpright()
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      const pills = ['All', 'In progress', 'Favourites', 'Sagas', 'Finished'].map((name) =>
        screen.getByRole('button', { name: `Show ${name}` }),
      )
      expect(pills.map((pill) => !!pill.props.accessibilityState?.selected)).toEqual([
        true,
        false,
        false,
        false,
        false,
      ])
      const widths = pills.map((pill) => StyleSheet.flatten(pill.props.style)?.width)
      expect(new Set(widths).size).toBe(1)
      expect(typeof widths[0]).toBe('number')
      const row = StyleSheet.flatten(screen.getByLabelText('Sections').props.style)
      expect(row?.flexWrap).toBe('wrap')
      expect(within(pills[0]!).getByText(String(FILMS.itemCount))).toBeTruthy()
      expect(within(pills[2]!).queryAllByText(/\d/)).toEqual([])
      expect(scrollsSideways()).toBe(false)
    })

    it('stands Shuffle beside the name with its word, then the toolbar as Sort, its direction and View', async () => {
      standUpright()
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      expect(controlLabels()).toEqual([
        'Shuffle Films',
        'Show All',
        'Show In progress',
        'Show Favourites',
        'Show Sagas',
        'Show Finished',
        'Sort: Title',
        'Order: A to Z',
        `View: ${LIBRARY_VIEW_LABELS.grid}`,
      ])
      expect(
        within(screen.getByRole('button', { name: 'Shuffle Films' })).getByText('Shuffle'),
      ).toBeTruthy()
      const sort = screen.getByRole('button', { name: 'Sort: Title' })
      expect(within(sort).getByText('Sort')).toBeTruthy()
      expect(within(sort).getByText('Title')).toBeTruthy()
      expect(screen.getByLabelText(SEARCH_FILMS)).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Show search' })).toBeNull()
    })

    it('opens a section from its pill, and keeps the pills where they were', async () => {
      standUpright()
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Show Favourites' }))
      expect(await screen.findByText(LIBRARY_COPY.favouritesEmpty('Films'))).toBeTruthy()
      expect(
        screen.getByRole('button', { name: 'Show Favourites' }).props.accessibilityState?.selected,
      ).toBe(true)
      expect(controlLabels().slice(0, 5)).toEqual([
        'Show All',
        'Show In progress',
        'Show Favourites',
        'Show Sagas',
        'Show Finished',
      ])
    })
  })

  describe('on an iPad held sideways', () => {
    const holdSideways = () => {
      mockWidth.mockReturnValue(WIDTHS.sideways)
      mockDeviceKind.mockReturnValue(DEVICE_KINDS.ipad)
    }

    it('draws the sections as a rail down the left, a row each with its count', async () => {
      holdSideways()
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      const rail = screen.getByLabelText('Sections')
      expect(StyleSheet.flatten(rail.props.style)?.flexWrap).toBeUndefined()
      const rows = within(rail).getAllByRole('button')
      expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
        'Show All',
        'Show In progress',
        'Show Favourites',
        'Show Sagas',
        'Show Finished',
      ])
      expect(rows.map((row) => !!row.props.accessibilityState?.selected)).toEqual([
        true,
        false,
        false,
        false,
        false,
      ])
      expect(within(rows[0]!).getByText(String(FILMS.itemCount))).toBeTruthy()
      // The rail stands outside the list, so it stays while the cards scroll.
      const [list] = screen.container.queryAll(
        (node) => typeof node.props.onViewableItemsChanged === 'function',
      )
      expect(within(list!).queryByLabelText('Sections')).toBeNull()
      expect(scrollsSideways()).toBe(false)
    })

    it("draws the views as a run of buttons at the toolbar's end, the one in use filled", async () => {
      holdSideways()
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      const views = within(screen.getByLabelText('View')).getAllByRole('button')
      expect(views.map((view) => view.props.accessibilityLabel)).toEqual([
        'View: Grid',
        'View: List',
        'View: Tiles',
        'View: Grouped',
      ])
      expect(views.map((view) => !!view.props.accessibilityState?.selected)).toEqual([
        true,
        false,
        false,
        false,
      ])
      expect(controlLabels().slice(0, 9)).toEqual([
        'Show All',
        'Show In progress',
        'Show Favourites',
        'Show Sagas',
        'Show Finished',
        'Shuffle Films',
        'Sort: Title',
        'Order: A to Z',
        'View: Grid',
      ])

      await fireEvent.press(screen.getByRole('button', { name: 'View: List' }))
      expect(useLibraryViews.getState().choices[`${NAS.id}/${FILMS.id}`]).toEqual({
        sort: MEDIA_SORTS.title,
        view: LIBRARY_VIEWS.list,
      })
      expect(
        screen.getByRole('button', { name: 'View: List' }).props.accessibilityState?.selected,
      ).toBe(true)
    })

    it('opens a section from its row of the rail', async () => {
      holdSideways()
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Show Sagas' }))
      expect(await screen.findByRole('button', { name: 'Night Trains' })).toBeTruthy()
      expect(
        screen.getByRole('button', { name: 'Show Sagas' }).props.accessibilityState?.selected,
      ).toBe(true)
    })
  })

  it("says each title's facts after its line in a tablet's list, and not in a phone's", async () => {
    useLibraryViews.setState({
      choices: { [`${NAS.id}/${FILMS.id}`]: { sort: MEDIA_SORTS.title, view: LIBRARY_VIEWS.list } },
    })
    standUpright()
    await renderLibrary({ id: FILMS.id })
    const busboys = await screen.findByRole('button', { name: 'Busboys' })
    expect(within(busboys).getByText('2026 · 1080p · HEVC')).toBeTruthy()
  })

  it("opens a card on its item's page, as this library shows it", async () => {
    await renderLibrary({ id: FILMS.id })
    await fireEvent.press(await screen.findByRole('button', { name: 'Busboys' }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.item,
      params: { [APP_ROUTE_PARAMS.id]: '51', [APP_ROUTE_PARAMS.library]: String(FILMS.id) },
    })
  })

  it('refetches with a sort the type allows, chosen from the sheet, and keeps it on this device', async () => {
    standUpright()
    const asked = sheets({ answer: SORT_FIELD_LABELS.added })
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })

    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Title' }))
    expect(asked).toEqual([
      {
        title: 'Sort',
        options: [
          ...sortFieldsFor(FILMS.settings.kind).map((field) => SORT_FIELD_LABELS[field]),
          'Cancel',
        ],
      },
    ])

    expect(await screen.findByRole('button', { name: 'Sort: Date added' })).toBeTruthy()
    await waitFor(() =>
      expect(cardTitles(FILM_TITLES)).toEqual(['Busboys', 'Night Train', 'Ashfall Gate']),
    )
    expect(mockServer.requests).toContain(
      pagePath({ call: listMediaPage, library: FILMS, sort: MEDIA_SORTS.added, offset: 0 }),
    )
    expect(screen.getByRole('button', { name: 'Order: Newest first' })).toBeTruthy()
    expect(useLibraryViews.getState().choices).toEqual({
      [`${NAS.id}/${FILMS.id}`]: { sort: MEDIA_SORTS.added },
      [`${NAS.id}/${SERIES.id}`]: { sort: MEDIA_SORTS.title },
    })
  })

  it("does not offer a sort a show library's type cannot use", async () => {
    standUpright()
    const asked = sheets({ answer: null })
    await renderLibrary({ id: SERIES.id })
    await screen.findByRole('button', { name: 'Saltmarsh' })

    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Title' }))
    const [sheet] = asked
    expect(sheet!.options).toEqual([
      ...sortFieldsFor(SERIES.settings.kind).map((field) => SORT_FIELD_LABELS[field]),
      'Cancel',
    ])
    expect(sheet!.options).not.toContain(SORT_FIELD_LABELS.size)
    expect(sheet!.options).not.toContain(SORT_FIELD_LABELS.resolution)
  })

  it("lists a show library by its best rated when this device's choice is one its type cannot use", async () => {
    standUpright()
    useLibraryViews.setState({
      choices: { [`${NAS.id}/${SERIES.id}`]: { sort: MEDIA_SORTS.largest } },
    })
    await renderLibrary({ id: SERIES.id })
    await screen.findByRole('button', { name: 'Saltmarsh' })

    expect(mockServer.requests).toContain(
      libraryPath({ call: getShowIndex, library: SERIES, sort: MEDIA_SORTS.ratingHigh }),
    )
    expect(mockServer.requests.some((path) => path.includes(MEDIA_SORTS.largest))).toBe(false)
    expect(screen.getByRole('button', { name: 'Sort: Rating' })).toBeTruthy()
  })

  it("files a show library's shows under their letters, past a leading The, as the web does", async () => {
    await renderLibrary({ id: SERIES.id })
    await screen.findByRole('button', { name: 'Saltmarsh' })

    const strip = screen.getByLabelText('Jump to a letter')
    expect(strip).toBeTruthy()
    const open = (name: string) =>
      !(screen.getByRole('button', { name }).props.accessibilityState?.disabled ?? false)
    expect(['A', 'B', 'S'].map(open)).toEqual([true, true, true])
    expect(['Numbers and symbols', 'C', 'T', 'Z'].map(open)).toEqual([false, false, false, false])
  })

  it("shows the server's grouping as folded buckets, each opening on a press", async () => {
    standUpright()
    mockServer.libraries = [GROUPED_FILMS]
    // A library opens on its grid; the grouped view is picked here.
    useLibraryViews.setState({
      choices: { [`${NAS.id}/${FILMS.id}`]: { view: LIBRARY_VIEWS.grouped } },
    })
    await renderLibrary({ id: FILMS.id })

    const bucket = await screen.findByRole('button', { name: '1080p, 3 videos' })
    expect(screen.getByRole('button', { name: 'Group by: Resolution' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Busboys' })).toBeNull()

    await fireEvent.press(bucket)
    expect(cardTitles(FILM_TITLES)).toEqual(['Busboys', 'Night Train', 'Ashfall Gate'])
  })

  it('offers only the views and groupings the type has', async () => {
    standUpright()
    const asked = sheets({ answer: null })
    mockServer.libraries = [GROUPED_FILMS]
    // A library opens on its grid; the grouped view is picked here.
    useLibraryViews.setState({
      choices: { [`${NAS.id}/${FILMS.id}`]: { view: LIBRARY_VIEWS.grouped } },
    })
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: '1080p, 3 videos' })

    await fireEvent.press(screen.getByRole('button', { name: 'Group by: Resolution' }))
    await fireEvent.press(screen.getByRole('button', { name: 'View: Grouped' }))
    expect(asked.map(({ title }) => title)).toEqual(['Group by', 'View'])
    expect(asked[0]!.options).toEqual(['Resolution', 'Video codec', 'Month added', 'Cancel'])
    expect(asked[1]!.options).toEqual(['Grid', 'List', 'Tiles', 'Grouped', 'Cancel'])
  })

  it('shows a library the web left on covers as its grid, and offers no covers here', async () => {
    standUpright()
    const asked = sheets({ answer: null })
    mockServer.libraries = [
      { ...FILMS, settings: { ...FILMS.settings, view: LIBRARY_VIEWS.covers } },
    ]
    await renderLibrary({ id: FILMS.id })

    expect(await screen.findByRole('button', { name: 'View: Grid' })).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: 'View: Grid' }))
    expect(asked[0]!.options).toEqual(['Grid', 'List', 'Tiles', 'Grouped', 'Cancel'])
  })

  it("stands the rows taller for the viewer's larger text, so captions are not cut", async () => {
    await renderLibrary({ id: FILMS.id })
    const normal = rowHeightOf(await screen.findByRole('button', { name: 'Busboys' }))

    mockFontScale.mockReturnValue(2)
    await renderLibrary({ id: FILMS.id })
    const larger = rowHeightOf(await screen.findByRole('button', { name: 'Busboys' }))
    expect(typeof normal === 'number' && typeof larger === 'number' && larger - normal).toBeCloseTo(
      linesHeightOf({ sizes: [SIZES.textSm, SIZES.textXs], fontScale: 1 }),
    )
  })

  it("stands a bucket's heading taller for the viewer's larger text, so its title is not cut", async () => {
    mockServer.libraries = [GROUPED_FILMS]
    // A library opens on its grid; the grouped view is picked here.
    useLibraryViews.setState({
      choices: { [`${NAS.id}/${FILMS.id}`]: { view: LIBRARY_VIEWS.grouped } },
    })
    const headingHeight = async () =>
      StyleSheet.flatten(
        (await screen.findByRole('button', { name: '1080p, 3 videos' })).props.style,
      )?.height ?? null
    await renderLibrary({ id: FILMS.id })
    expect(await headingHeight()).toBe(SIZES.fieldHeight + SIZES.space2)

    mockFontScale.mockReturnValue(3)
    await renderLibrary({ id: FILMS.id })
    expect(await headingHeight()).toBeCloseTo(
      linesHeightOf({ sizes: [SIZES.textLg], fontScale: 3 }) + SIZES.space2,
    )
  })

  it('filters the grid by its search box once typing pauses, never for each key', async () => {
    standUpright()
    jest.useFakeTimers()
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    await typeSearch(FILM_SEARCHES.busboys)
    await pause(SEARCH_DELAY_MS - 1)
    expect(filmSearches()).toEqual([])
    expect(cardTitles(FILM_TITLES)).toEqual(['Ashfall Gate', 'Busboys', 'Night Train'])

    await pause(1)
    expect(filmSearches()).toEqual([
      libraryPath({
        call: getMediaIndex,
        library: FILMS,
        sort: MEDIA_SORTS.title,
        search: FILM_SEARCHES.busboys,
      }),
    ])
    await waitFor(() => expect(cardTitles(FILM_TITLES)).toEqual(['Busboys']))
  })

  it('searches at once when the keyboard sends it, and lists everything again once cleared', async () => {
    standUpright()
    jest.useFakeTimers()
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    await typeSearch(FILM_SEARCHES.busboys)
    await fireEvent(screen.getByLabelText(SEARCH_FILMS), NATIVE_EVENTS.submitEditing, {
      nativeEvent: { text: FILM_SEARCHES.busboys },
    })
    expect(filmSearches()).toHaveLength(1)
    await waitFor(() => expect(cardTitles(FILM_TITLES)).toEqual(['Busboys']))

    await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }))
    await waitFor(() =>
      expect(cardTitles(FILM_TITLES)).toEqual(['Ashfall Gate', 'Busboys', 'Night Train']),
    )
    await pause(SEARCH_DELAY_MS * 5)
    expect(filmSearches()).toHaveLength(1)
  })

  it('says when nothing in the library matches the search', async () => {
    standUpright()
    jest.useFakeTimers()
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    await typeSearch(FILM_SEARCHES.nothing)
    await pause(SEARCH_DELAY_MS)
    expect(await screen.findByText(`Nothing here matches "${FILM_SEARCHES.nothing}".`)).toBeTruthy()
  })

  it('says nothing matches only once the server says so, not while the last search stands in', async () => {
    standUpright()
    jest.useFakeTimers()
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    await typeSearch(FILM_SEARCHES.nothing)
    await pause(SEARCH_DELAY_MS)
    expect(await screen.findByText(`Nothing here matches "${FILM_SEARCHES.nothing}".`)).toBeTruthy()

    const answer = heldAnswer()
    const searched = libraryPath({
      call: getMediaIndex,
      library: FILMS,
      sort: MEDIA_SORTS.title,
      search: FILM_SEARCHES.busboys,
    })
    mockServer.reads = (path) => (path === searched ? answer.answer : Promise.resolve())
    const field = screen.getByLabelText(SEARCH_FILMS)
    await fireEvent.changeText(field, FILM_SEARCHES.busboys)
    await fireEvent(field, NATIVE_EVENTS.submitEditing, {
      nativeEvent: { text: FILM_SEARCHES.busboys },
    })
    await waitFor(() => expect(mockServer.requests).toContain(searched))
    expect(screen.queryByText(/^Nothing here matches/)).toBeNull()

    answer.release()
    expect(await screen.findByRole('button', { name: 'Busboys' })).toBeTruthy()
  })
  it("shows raven's loading mark, never a line of words, while the library's videos are read", async () => {
    const answer = heldAnswer()
    const listing = `${libraryPath({ call: getMediaIndex, library: FILMS })}?`
    mockServer.reads = (path) => (path.startsWith(listing) ? answer.answer : Promise.resolve())
    await renderLibrary({ id: FILMS.id })
    expect(await screen.findByRole('progressbar', { name: 'Gathering the videos' })).toBeTruthy()
    expect(screen.queryByText('Gathering the videos')).toBeNull()
    expect(screen.getByRole('header', { name: 'Films' })).toBeTruthy()

    answer.release()
    expect(await screen.findByRole('button', { name: 'Night Train' })).toBeTruthy()
    expect(screen.queryByRole('progressbar', { name: 'Gathering the videos' })).toBeNull()
  })
  it('lets the cards take the first tap while the keyboard is up', async () => {
    await renderLibrary({ id: FILMS.id })
    const card = await screen.findByRole('button', { name: 'Night Train' })
    expect(keyboardTapsAbove(card)).toEqual(['handled'])
  })

  it('leaves the keyboard down as it opens: its box is there to be chosen', async () => {
    standUpright()
    await renderLibrary({ id: FILMS.id })
    expect((await screen.findByLabelText(SEARCH_FILMS)).props.autoFocus).toBe(false)
  })

  it('opens on the search it was handed, as a search through every library hands it over', async () => {
    await renderLibrary({ id: FILMS.id, query: FILM_SEARCHES.busboys })
    expect(await screen.findByRole('button', { name: 'Busboys' })).toBeTruthy()
    expect(screen.getByLabelText(SEARCH_FILMS).props.value).toBe(FILM_SEARCHES.busboys)
    expect(cardTitles(FILM_TITLES)).toEqual(['Busboys'])
    expect(mockServer.requests).not.toContain(
      libraryPath({ call: getMediaIndex, library: FILMS, sort: MEDIA_SORTS.title }),
    )
  })

  it('says a library that is not there is not there', async () => {
    await renderLibrary({ id: 99 })
    expect(await screen.findByText('This library is not on the server.')).toBeTruthy()
  })

  it('asks for nothing when the address names no library', async () => {
    await renderLibrary({ id: '1e3' })
    expect(await screen.findByText('This library is not on the server.')).toBeTruthy()
    expect(
      mockServer.requests.some((path) =>
        path.startsWith(`${APP_CLIENT_CALLS.listLibraries.path}/`),
      ),
    ).toBe(false)
  })

  it('reads the grouped view whole, since its buckets cut the whole listing', async () => {
    mockServer.libraries = [GROUPED_FILMS]
    useLibraryViews.setState({
      choices: { [`${NAS.id}/${FILMS.id}`]: { view: LIBRARY_VIEWS.grouped } },
    })
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: '1080p, 3 videos' })
    expect(mockServer.requests.some(readsWhole)).toBe(true)
  })

  describe('a long library, read a page at a time', () => {
    it('reads its index and the first page as it opens, and no page past the screen', async () => {
      listArchive()
      await renderLibrary({ id: ARCHIVE.id })
      expect(await screen.findByRole('button', { name: archiveTitleAt(0) })).toBeTruthy()
      expect(mockServer.requests).toContain(
        libraryPath({ call: getMediaIndex, library: ARCHIVE, sort: MEDIA_SORTS.title }),
      )
      expect(archivePagesAsked()).toEqual([0])
      expect(mockServer.requests.some(readsWhole)).toBe(false)
      expect(screen.getByText('200 videos')).toBeTruthy()
    })

    it('reads a page once its rows reach the window, that page alone', async () => {
      listArchive()
      await renderLibrary({ id: ARCHIVE.id })
      await screen.findByRole('button', { name: archiveTitleAt(0) })

      // Five rows in view and a screen of look-ahead either way: places 120 to 134, all on page 2.
      await viewRows({ first: 125, last: 129 })
      await waitFor(() => expect(archivePagesAsked()).toEqual([0, 2 * LISTING_PAGE.size]))
    })

    it('jumps at once, never scrolled through, to the row of the place a mark names, and reads its page', async () => {
      listArchive()
      const scrolls = jest.spyOn(FlatList.prototype, 'scrollToOffset')
      await renderLibrary({ id: ARCHIVE.id })
      const first = await screen.findByRole('button', { name: archiveTitleAt(0) })
      const rowHeight = rowHeightOf(first)
      const strip = within(screen.getByLabelText('Jump to a letter'))

      await fireEvent.press(strip.getByRole('button', { name: 'A' }))
      // S is the 19th letter, and each letter holds a run of films: its first is at 144.
      const at = 18 * ARCHIVE_PER_LETTER
      await fireEvent.press(strip.getByRole('button', { name: 'S' }))
      const [top, toS] = scrolls.mock.calls.map(([options]) => options)
      expect(top?.animated).toBe(false)
      expect(toS?.animated).toBe(false)
      expect(typeof rowHeight === 'number' && (toS?.offset ?? 0) - (top?.offset ?? 0)).toBeCloseTo(
        at * (typeof rowHeight === 'number' ? rowHeight : 0),
      )
      await waitFor(() => expect(archivePagesAsked()).toEqual([0, 2 * LISTING_PAGE.size]))
    })

    it('reads a random deal for Shuffle only as it is pressed, and plays the first of it', async () => {
      listArchive()
      await renderLibrary({ id: ARCHIVE.id })
      await screen.findByRole('button', { name: archiveTitleAt(0) })
      const deals = () =>
        mockServer.requests.filter(
          (path) => listingPageQuery.decode(queryOf(path)).sort === MEDIA_SORTS.random,
        )
      expect(deals()).toEqual([])

      await fireEvent.press(screen.getByRole('button', { name: 'Shuffle Archive' }))
      await waitFor(() => expect(mockPush).toHaveBeenCalled())
      const [deal] = deals()
      expect(deal?.startsWith(libraryPath({ call: listMediaPage, library: ARCHIVE }))).toBe(true)
      expect(listingPageQuery.decode(queryOf(deal ?? '')).limit).toBe(LISTING_PAGE.most)
      expect(deals()).toHaveLength(1)
      expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: APP_ROUTES.play }))
    })
  })

  describe('favourites', () => {
    it("opens a library's favourites from a button, each a card", async () => {
      standUpright()
      mockServer.favourites = [{ media: NIGHT_TRAIN, poster: null }]
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Show Favourites' }))

      expect(await screen.findByText('1 favourite')).toBeTruthy()
      expect(screen.getByRole('button', { name: /Night Train/ })).toBeTruthy()
      expect(screen.queryByRole('button', { name: /Busboys/ })).toBeNull()
      expect(screen.getByRole('button', { name: 'Show All' })).toBeTruthy()
    })

    it('says so when the library has none', async () => {
      standUpright()
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Show Favourites' }))

      expect(await screen.findByText(LIBRARY_COPY.favouritesEmpty('Films'))).toBeTruthy()
    })
  })

  describe('recently finished', () => {
    it('opens what was finished in a library from a button, each a card', async () => {
      standUpright()
      mockServer.finished = [BUSBOYS_FINISHED]
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Show Finished' }))

      expect(await screen.findByText('1 video finished')).toBeTruthy()
      expect(screen.getByRole('button', { name: /Busboys/ })).toBeTruthy()
      expect(screen.queryByRole('button', { name: /Night Train/ })).toBeNull()
    })

    it('says so when nothing was finished there', async () => {
      standUpright()
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Show Finished' }))

      expect(
        await screen.findByText(
          LIBRARY_COPY.finishedEmpty({ name: FILMS.name, percent: FILMS.settings.watchedPercent }),
        ),
      ).toBeTruthy()
    })
  })

  describe('sagas', () => {
    it("opens a movies library's sagas from a button, each a card that opens its page", async () => {
      standUpright()
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Show Sagas' }))

      expect(await screen.findByRole('button', { name: 'Night Trains' })).toBeTruthy()
      expect(screen.getByText('2 movies, 2021 to 2025')).toBeTruthy()
      expect(screen.getByText('1 saga')).toBeTruthy()
      await fireEvent.press(screen.getByRole('button', { name: 'Night Trains' }))
      expect(mockPush).toHaveBeenCalledWith({
        pathname: APP_ROUTES.saga,
        params: {
          [APP_ROUTE_PARAMS.id]: NIGHT_SAGA.tmdbId,
          [APP_ROUTE_PARAMS.library]: String(FILMS.id),
        },
      })
      // Back to the listing, and on to the sagas again: the buttons name where each goes.
      expect(screen.getByRole('button', { name: 'Show All' })).toBeTruthy()
    })

    it('says so when the library has none', async () => {
      standUpright()
      mockServer.sagas = []
      await renderLibrary({ id: FILMS.id })
      await screen.findByRole('button', { name: 'Night Train' })

      await fireEvent.press(screen.getByRole('button', { name: 'Show Sagas' }))

      expect(await screen.findByText(LIBRARY_COPY.sagasEmpty('Films'))).toBeTruthy()
    })

    it('offers no sagas where files are not matched to movies', async () => {
      standUpright()
      await renderLibrary({ id: SERIES.id })
      await screen.findByRole('button', { name: 'Saltmarsh' })

      expect(screen.queryByRole('button', { name: 'Show Sagas' })).toBeNull()
    })
  })
})
