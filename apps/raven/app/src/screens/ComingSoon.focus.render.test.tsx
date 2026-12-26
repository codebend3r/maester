import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { type ApiClient, REQUESTS_COPY, UPCOMING_SHELVES } from '@raven/core'
import type * as Native from '@raven/native'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'

import { GRID_MORE_COPY } from '@/layouts/copy'
import { APP_ROUTES, APP_ROUTE_PARAMS } from '@/routes'
import { ComingSoon } from '@/screens/ComingSoon'
import { UpcomingShelf } from '@/screens/UpcomingShelf'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { cardNamed } from '@/test/cardNamed'
import { heldAnswer } from '@/test/heldAnswer'
import { NAS } from '@/test/homeServer'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import type * as NavigationFocus from '@/test/navigationFocus'
import {
  askedFor,
  leaveTestScreen,
  resetTestScreen,
  returnToTestScreen,
} from '@/test/navigationFocus'
import { renderScreen } from '@/test/renderScreen'
import {
  NO_REQUESTS,
  SHELF_TITLES,
  requestsApi,
  shelfPageAfter,
  shelfTitleAt,
} from '@/test/requestsServer'

type GetShelf = ApiClient['getUpcomingShelf']

const mockPush = jest.fn()
const mockGetShelf = jest.fn<GetShelf>()
const mockShelf = UPCOMING_SHELVES.movies
const mockApi = jest.fn(() =>
  requestsApi({ requests: () => NO_REQUESTS, getUpcomingShelf: (asked) => mockGetShelf(asked) }),
)

// The layouts pick their variant once, as they load, so the TV is set before anything does.
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const platform = jest.requireActual<{ default: object }>(
    'react-native/Libraries/Utilities/Platform',
  )
  Object.defineProperty(platform.default, 'isTV', { get: () => true })
  return platform
})
jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
  useRouter: () => ({
    push: mockPush,
    back: jest.fn(),
    canGoBack: () => true,
    dismissTo: jest.fn(),
  }),
  useLocalSearchParams: () => ({ shelf: mockShelf }),
}))
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: () => mockApi(),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

// The TV's list waits for the height left under the header, which jest never lays out.
const layOut = async () => {
  const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 1920, height: 800 } } }
  // One at a time: each event is an act() of its own, and they may not overlap.
  await screen.container
    .queryAll((node) => typeof node.props.onLayout === 'function')
    .reduce<Promise<void>>(async (before, node) => {
      await before
      await fireEvent(node, NATIVE_EVENTS.layout, layout)
    }, Promise.resolve())
}

// The list says its first `rows` rows are in view, as the remote going down it would have it say.
const showRows = async (rows: number): Promise<void> => {
  const [list] = screen.container.queryAll(
    (node) => typeof node.props.onViewableItemsChanged === 'function',
  )
  const viewableItems = Array.from({ length: rows }, (_, index) => ({ index, isViewable: true }))
  await act(async () => {
    list?.props.onViewableItemsChanged({ viewableItems, changed: [] })
  })
}

// More rows than a page of titles fills.
const WHOLE_PAGE_ROWS = SHELF_TITLES.page

const HEADING = REQUESTS_COPY.shelfPage.open(REQUESTS_COPY.shelves.movies)
const FIRST = shelfTitleAt(1)
const LAST_READ = shelfTitleAt(2)

const setUp = () => {
  jest.clearAllMocks()
  resetTestScreen()
  mockGetShelf.mockImplementation(async ({ after }) => shelfPageAfter(after))
  useAppPrefs.setState(DEFAULT_APP_PREFS)
  useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
}

describe('Requests on a TV', () => {
  beforeEach(setUp)

  it("opens on the first shelf's heading, which leads to its page and never folds the row under it", async () => {
    await renderScreen({ ui: <ComingSoon /> })
    await layOut()
    const heading = await screen.findByRole('link', { name: HEADING })
    expect(heading.props.hasTVPreferredFocus).toBe(true)
    await fireEvent.press(heading)
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.comingSoonShelf,
      params: { [APP_ROUTE_PARAMS.shelf]: mockShelf },
    })
    expect(screen.getByRole('button', { name: cardNamed(FIRST.title) })).toBeTruthy()
  })

  it('takes the remote back to the heading its page was opened from', async () => {
    await renderScreen({ ui: <ComingSoon /> })
    await layOut()
    await fireEvent.press(await screen.findByRole('link', { name: HEADING }))
    await leaveTestScreen()
    await returnToTestScreen()
    expect(askedFor()).toContain(HEADING)
  })

  it('takes the remote back to the card its title was opened from', async () => {
    await renderScreen({ ui: <ComingSoon /> })
    await layOut()
    await fireEvent.press(
      await screen.findByRole('button', { name: cardNamed(shelfTitleAt(3).title) }),
    )
    await leaveTestScreen()
    await returnToTestScreen()
    expect(askedFor()).toContainEqual(expect.stringMatching(cardNamed(shelfTitleAt(3).title)))
    expect(askedFor()).not.toContain(HEADING)
  })

  it('has the search box, which a library leaves to Home', async () => {
    await renderScreen({ ui: <ComingSoon /> })
    expect(await screen.findByLabelText(REQUESTS_COPY.search.label)).toBeTruthy()
  })
})

describe("A Requests shelf's own page on a TV", () => {
  beforeEach(setUp)

  it('asks for no more while its end is far off', async () => {
    // Seven stand across, so a page of twenty ends within the look-ahead of the first screen.
    const long = SHELF_TITLES.page * 3
    mockGetShelf.mockResolvedValue({
      titles: Array.from({ length: long }, (_, at) => shelfTitleAt(at + 1)),
      next: String(long),
    })
    await renderScreen({ ui: <UpcomingShelf /> })
    await screen.findByRole('header', { name: REQUESTS_COPY.shelves.movies })
    await layOut()
    await screen.findByRole('button', { name: cardNamed(FIRST.title) })
    expect(mockGetShelf).toHaveBeenCalledTimes(1)
  })

  it('opens on its first title and marks the next page at its foot while it is read', async () => {
    const second = heldAnswer()
    mockGetShelf.mockImplementation(async ({ after }) => {
      if (after !== null) await second.answer
      return shelfPageAfter(after)
    })
    await renderScreen({ ui: <UpcomingShelf /> })
    await screen.findByRole('header', { name: REQUESTS_COPY.shelves.movies })
    await layOut()
    const first = await screen.findByRole('button', { name: cardNamed(FIRST.title) })
    expect(first.props.hasTVPreferredFocus).toBe(true)
    await fireEvent(first, NATIVE_EVENTS.focus)
    await showRows(WHOLE_PAGE_ROWS)
    expect(screen.getByLabelText(REQUESTS_COPY.shelfPage.loadingMore.movies)).toBeTruthy()

    await act(async () => second.release())
    await waitFor(() =>
      expect(screen.queryByLabelText(REQUESTS_COPY.shelfPage.loadingMore.movies)).toBeNull(),
    )
    // The cards that arrive leave the remote where it is.
    expect(askedFor()).toEqual([])
    expect(mockGetShelf).toHaveBeenCalledTimes(2)
  })

  it('sends the remote to the last title read as a failed page is asked for again', async () => {
    mockGetShelf.mockImplementation(async ({ after }) => {
      if (after !== null) throw new Error('TMDB is out of reach')
      // Few enough that the list draws the last of them without scrolling.
      return { titles: [FIRST, LAST_READ], next: String(SHELF_TITLES.page) }
    })
    await renderScreen({ ui: <UpcomingShelf /> })
    await screen.findByRole('header', { name: REQUESTS_COPY.shelves.movies })
    await layOut()
    await screen.findByRole('button', { name: cardNamed(FIRST.title) })
    await showRows(WHOLE_PAGE_ROWS)
    await screen.findByText('TMDB is out of reach')

    mockGetShelf.mockImplementation(async ({ after }) => shelfPageAfter(after))
    await fireEvent.press(screen.getByRole('button', { name: GRID_MORE_COPY.tryAgain }))
    await waitFor(() =>
      expect(askedFor()).toContainEqual(expect.stringMatching(cardNamed(LAST_READ.title))),
    )
    await waitFor(() => expect(screen.queryByText('TMDB is out of reach')).toBeNull())
  })
})
