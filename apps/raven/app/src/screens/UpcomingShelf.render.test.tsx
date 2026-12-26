import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { type ApiClient, REQUESTS_COPY, type TitleRequests, UPCOMING_SHELVES } from '@raven/core'
import type * as Native from '@raven/native'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'

import { GRID_MORE_COPY } from '@/layouts/copy'
import { APP_ROUTES, APP_ROUTE_PARAMS } from '@/routes'
import { UPCOMING_SHELF_COPY } from '@/screens/copy'
import { UpcomingShelf } from '@/screens/UpcomingShelf'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { cardNamed } from '@/test/cardNamed'
import { heldAnswer } from '@/test/heldAnswer'
import { NAS } from '@/test/homeServer'
import { renderScreen } from '@/test/renderScreen'
import {
  NO_REQUESTS,
  SHELF_TITLES,
  requestsApi,
  requestsFor,
  shelfPageAfter,
  shelfTitleAt,
} from '@/test/requestsServer'

type GetShelf = ApiClient['getUpcomingShelf']

const mockParams = jest.fn((): Record<string, string> => ({}))
const mockPush = jest.fn()
const mockBack = jest.fn()
const mockGetShelf = jest.fn<GetShelf>()
const mockServer: { requests: TitleRequests } = { requests: NO_REQUESTS }
const mockApi = jest.fn(() =>
  requestsApi({
    requests: () => mockServer.requests,
    getUpcomingShelf: (asked) => mockGetShelf(asked),
  }),
)

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush, back: mockBack, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams(),
}))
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

const { shelfPage } = REQUESTS_COPY
const FIRST = shelfTitleAt(1)
const LAST = shelfTitleAt(SHELF_TITLES.total)

// How often the page after `after` was asked for.
const asksAfter = (after: string | null): number =>
  mockGetShelf.mock.calls.filter(([asked]) => asked.after === after).length

const SECOND_PAGE = String(SHELF_TITLES.page)

describe("A Requests shelf's own page on a phone or tablet", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockServer.requests = NO_REQUESTS
    mockGetShelf.mockImplementation(async ({ after }) => shelfPageAfter(after))
    mockParams.mockReturnValue({ [APP_ROUTE_PARAMS.shelf]: UPCOMING_SHELVES.movies })
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  it("is headed as the shelf is, says what it holds, opens a title's own page and goes back", async () => {
    await renderScreen({ ui: <UpcomingShelf /> })
    expect(await screen.findByRole('header', { name: REQUESTS_COPY.shelves.movies })).toBeTruthy()
    expect(screen.getByText(shelfPage.intros.movies)).toBeTruthy()
    await fireEvent.press(await screen.findByRole('button', { name: cardNamed(FIRST.title) }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.comingSoonTitle,
      params: { [APP_ROUTE_PARAMS.type]: FIRST.type, [APP_ROUTE_PARAMS.tmdbId]: FIRST.tmdbId },
    })
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }))
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('reads the next page once as the end nears, marks it at the foot, and stops at the last', async () => {
    const second = heldAnswer()
    mockGetShelf.mockImplementation(async ({ after }) => {
      if (after !== null) await second.answer
      return shelfPageAfter(after)
    })
    await renderScreen({ ui: <UpcomingShelf /> })
    expect(await screen.findByLabelText(shelfPage.loadingMore.movies)).toBeTruthy()
    expect(screen.queryByLabelText(REQUESTS_COPY.loading)).toBeNull()
    expect(asksAfter(SECOND_PAGE)).toBe(1)

    await act(async () => second.release())
    await waitFor(() => expect(screen.queryByLabelText(shelfPage.loadingMore.movies)).toBeNull())
    expect(screen.getByRole('button', { name: cardNamed(FIRST.title) })).toBeTruthy()
    expect(mockGetShelf).toHaveBeenCalledTimes(2)
  })

  it('says why a page failed, asks no more by itself, and tries again when told', async () => {
    mockGetShelf.mockImplementation(async ({ after }) => {
      if (after !== null) throw new Error('TMDB is out of reach')
      return shelfPageAfter(after)
    })
    await renderScreen({ ui: <UpcomingShelf /> })
    expect(await screen.findByText('TMDB is out of reach')).toBeTruthy()
    expect(screen.getByRole('button', { name: cardNamed(FIRST.title) })).toBeTruthy()
    const asked = asksAfter(SECOND_PAGE)

    mockGetShelf.mockImplementation(async ({ after }) => shelfPageAfter(after))
    await fireEvent.press(screen.getByRole('button', { name: GRID_MORE_COPY.tryAgain }))
    await waitFor(() => expect(screen.queryByText('TMDB is out of reach')).toBeNull())
    expect(asksAfter(SECOND_PAGE)).toBe(asked + 1)
  })

  it('offers to try again when not even the first page could be read', async () => {
    mockGetShelf.mockRejectedValue(new Error('TMDB is out of reach'))
    await renderScreen({ ui: <UpcomingShelf /> })
    await screen.findByText('TMDB is out of reach')

    mockGetShelf.mockImplementation(async ({ after }) => shelfPageAfter(after))
    await fireEvent.press(screen.getByRole('button', { name: GRID_MORE_COPY.tryAgain }))
    expect(await screen.findByRole('button', { name: cardNamed(FIRST.title) })).toBeTruthy()
  })

  it('leaves out what is requested once told to, and keeps the choice', async () => {
    mockServer.requests = requestsFor([FIRST])
    await renderScreen({ ui: <UpcomingShelf /> })
    const requested = cardNamed(FIRST.title)
    await screen.findByRole('button', { name: requested })
    await fireEvent.press(
      screen.getByRole('button', { name: UPCOMING_SHELF_COPY.hideRequested(false) }),
    )
    expect(screen.queryByRole('button', { name: requested })).toBeNull()
    expect(screen.getByRole('button', { name: cardNamed(shelfTitleAt(2).title) })).toBeTruthy()
    expect(
      screen.getByRole('button', { name: UPCOMING_SHELF_COPY.hideRequested(true) }).props
        .accessibilityState,
    ).toMatchObject({ selected: true })
    expect(useAppPrefs.getState().isHidingRequested).toBe(true)
  })

  it('reads on past a page whose every title is hidden', async () => {
    useAppPrefs.setState({ isHidingRequested: true })
    mockServer.requests = requestsFor(
      Array.from({ length: SHELF_TITLES.page }, (_, at) => shelfTitleAt(at + 1)),
    )
    await renderScreen({ ui: <UpcomingShelf /> })
    expect(await screen.findByRole('button', { name: cardNamed(LAST.title) })).toBeTruthy()
    expect(screen.queryByText(shelfPage.allRequested)).toBeNull()
  })

  it('says all of it is requested only once there is no page left to read', async () => {
    useAppPrefs.setState({ isHidingRequested: true })
    mockServer.requests = requestsFor(
      Array.from({ length: SHELF_TITLES.total }, (_, at) => shelfTitleAt(at + 1)),
    )
    await renderScreen({ ui: <UpcomingShelf /> })
    expect(await screen.findByText(shelfPage.allRequested)).toBeTruthy()
    expect(asksAfter(SECOND_PAGE)).toBe(1)
  })

  it('says so when the address names no shelf', async () => {
    mockParams.mockReturnValue({ [APP_ROUTE_PARAMS.shelf]: 'albums' })
    await renderScreen({ ui: <UpcomingShelf /> })
    expect(await screen.findByText(UPCOMING_SHELF_COPY.missing)).toBeTruthy()
    expect(mockGetShelf).not.toHaveBeenCalled()
  })
})
