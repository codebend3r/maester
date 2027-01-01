import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  type ApiClient,
  ITEM_TYPES,
  REQUESTS_COPY,
  REQUESTS_PAGES,
  REQUEST_STATUSES,
  type RequestsPage,
  type TitleHolding,
  type TitleRequestAsk,
  type TitleRequests,
  type Upcoming,
  type UpcomingDetails,
  type UpcomingTitle,
  UPCOMING_SHELVES,
} from '@raven/core'
import type * as Native from '@raven/native'
import { fireEvent, screen, within } from '@testing-library/react-native'

import { APP_ROUTES, APP_ROUTE_PARAMS, hrefOf, itemTarget } from '@/routes'
import { ComingSoon } from '@/screens/ComingSoon'
import { ComingSoonTitle } from '@/screens/ComingSoonTitle'
import { useActiveServer } from '@/stores/activeServer'
import { cardNamed } from '@/test/cardNamed'
import { NAS, homeApi } from '@/test/homeServer'
import { COPPER_RATINGS } from '@/test/ratings'
import { renderScreen } from '@/test/renderScreen'

const DUNE: UpcomingTitle = {
  type: ITEM_TYPES.movie,
  tmdbId: '693134',
  title: 'Dune: Part Three',
  released: '2026-12-18',
  poster: '/dune.jpg',
  ratings: [],
}

const UPCOMING: Upcoming = { movies: [DUNE], shows: [], documentaries: [], anime: [] }

// A title out years ago, as the search of every movie and show finds it.
const ARRIVAL: UpcomingTitle = {
  type: ITEM_TYPES.movie,
  tmdbId: '329865',
  title: 'Arrival',
  released: '2016-11-11',
  poster: '/arrival.jpg',
  metacritic: 81,
  ratings: [],
}

let mockUpcoming: Upcoming = UPCOMING

const mockSearched = jest.fn<(query: string) => void>()

const DETAILS: UpcomingDetails = {
  ...DUNE,
  backdrop: null,
  summary: 'Paul walks the golden path.',
  tagline: null,
  genres: ['Science Fiction'],
  runtime: 165,
  credits: [],
  metacritic: null,
}

const NO_REQUESTS: TitleRequests = {
  requests: [],
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
}

const REQUESTED: TitleRequests = {
  ...NO_REQUESTS,
  requests: [
    {
      type: DUNE.type,
      tmdbId: DUNE.tmdbId,
      title: DUNE.title,
      status: REQUEST_STATUSES.searching,
      requestedAt: '2026-11-20T15:00:00.000Z',
      isMine: true,
      isHeld: false,
      libraryItemId: null,
    },
  ],
}

let mockRequests: TitleRequests = NO_REQUESTS
let mockHolding: TitleHolding = { status: null, libraryItemId: null }
let mockDetails: UpcomingDetails = DETAILS
const mockAsked = jest.fn<(ask: TitleRequestAsk) => void>()
const mockPush = jest.fn()
const mockBack = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({}))
const mockApi = jest.fn((): ApiClient => ({
  ...homeApi(NAS),
  getUpcoming: async () => mockUpcoming,
  getUpcomingDetails: async () => mockDetails,
  listRequests: async () => mockRequests,
  getRequestHolding: async () => mockHolding,
  searchUpcoming: async (query) => {
    mockSearched(query)
    return { titles: [{ ...ARRIVAL, libraryItemId: null }] }
  },
  requestDownload: async (ask) => {
    mockAsked(ask)
    mockRequests = REQUESTED
    const [made] = REQUESTED.requests
    if (made === undefined) throw new Error('no request')
    return made
  },
}))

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

describe('Coming soon on a phone or tablet', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRequests = NO_REQUESTS
    mockDetails = DETAILS
    mockUpcoming = UPCOMING
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  it("shelves what is on its way under the web's headings, and opens a title's own page", async () => {
    await renderScreen({ ui: <ComingSoon /> })
    expect(screen.getByRole('header', { name: REQUESTS_COPY.title })).toBeTruthy()
    await fireEvent.press(await screen.findByRole('button', { name: cardNamed(DUNE.title) }))
    expect(screen.getByText(REQUESTS_COPY.shelves.movies)).toBeTruthy()
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.comingSoonTitle,
      params: { [APP_ROUTE_PARAMS.type]: DUNE.type, [APP_ROUTE_PARAMS.tmdbId]: DUNE.tmdbId },
    })
  })

  it("opens a shelf's own page from its heading, which never folds", async () => {
    await renderScreen({ ui: <ComingSoon /> })
    const heading = await screen.findByRole('link', {
      name: REQUESTS_COPY.shelfPage.open(REQUESTS_COPY.shelves.movies),
    })
    expect(heading.props.accessibilityState?.expanded).toBeUndefined()
    await fireEvent.press(heading)
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.comingSoonShelf,
      params: { [APP_ROUTE_PARAMS.shelf]: UPCOMING_SHELVES.movies },
    })
    expect(screen.getByRole('button', { name: cardNamed(DUNE.title) })).toBeTruthy()
  })

  it('ends each shelf on a whole row, two of movies and one of documentaries, and leaves the rest to its page', async () => {
    const titlesOf = (name: string): UpcomingTitle[] =>
      Array.from({ length: 16 }, (_, at) => ({ ...DUNE, tmdbId: `${name}${at}`, title: name }))
    mockUpcoming = {
      ...UPCOMING,
      movies: titlesOf('Slow River'),
      documentaries: titlesOf('Deep Field'),
    }
    await renderScreen({ ui: <ComingSoon /> })
    const documentaries = await screen.findAllByRole('button', { name: cardNamed('Deep Field') })
    expect(screen.getAllByRole('button', { name: cardNamed('Slow River') })).toHaveLength(
      2 * documentaries.length,
    )
    expect(documentaries.length).toBeLessThan(8)
  })

  it('searches every movie and show, out already or still to come, and opens what it finds', async () => {
    await renderScreen({ ui: <ComingSoon /> })
    await screen.findByRole('button', { name: cardNamed(DUNE.title) })
    await fireEvent.changeText(screen.getByLabelText(REQUESTS_COPY.search.label), 'arrival')
    // A title that is out wears its scores in a strip under its day, never in words.
    const found = await screen.findByRole('button', { name: cardNamed(ARRIVAL.title) })
    expect(within(found).getByText(REQUESTS_COPY.release.out)).toBeTruthy()
    expect(within(found).getByText('Meta')).toBeTruthy()
    expect(screen.queryByText(/Metacritic/u)).toBeNull()
    await fireEvent.press(found)
    expect(mockSearched).toHaveBeenCalledWith('arrival')
    expect(screen.queryByRole('button', { name: cardNamed(DUNE.title) })).toBeNull()
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.comingSoonTitle,
      params: { [APP_ROUTE_PARAMS.type]: ARRIVAL.type, [APP_ROUTE_PARAMS.tmdbId]: ARRIVAL.tmdbId },
    })
  })

  it('shows a button for every page, the one on screen filled and said as selected', async () => {
    await renderScreen({ ui: <ComingSoon /> })
    await screen.findByRole('button', { name: cardNamed(DUNE.title) })
    const pageButton = (page: RequestsPage) =>
      screen.getByRole('button', { name: REQUESTS_COPY.showPage(REQUESTS_COPY.pages[page]) })
    expect(pageButton(REQUESTS_PAGES.discover).props.accessibilityState).toMatchObject({
      selected: true,
    })
    expect(pageButton(REQUESTS_PAGES.pending).props.accessibilityState).toMatchObject({
      selected: false,
    })
    await fireEvent.press(pageButton(REQUESTS_PAGES.pending))
    expect(pageButton(REQUESTS_PAGES.discover).props.accessibilityState).toMatchObject({
      selected: false,
    })
    expect(pageButton(REQUESTS_PAGES.pending).props.accessibilityState).toMatchObject({
      selected: true,
    })
  })

  // What the green check on a requested title's poster says to a screen reader.
  const REQUESTED_MARK = 'Requested'

  it('has a page for the requests still pending and one for those added, and none for everyone’s', async () => {
    mockRequests = REQUESTED
    mockDetails = { ...DETAILS, ratings: COPPER_RATINGS }
    await renderScreen({ ui: <ComingSoon /> })
    // A requested title wears the green check on Discover, and says so.
    await screen.findByRole('button', {
      name: new RegExp(`^${DUNE.title}, ${REQUESTED_MARK}, `, 'u'),
    })
    expect(screen.queryByLabelText(REQUESTS_COPY.showPage(REQUESTS_COPY.pages.everyone))).toBeNull()

    await fireEvent.press(
      screen.getByLabelText(REQUESTS_COPY.showPage(REQUESTS_COPY.pages.pending)),
    )
    expect(await screen.findByText(/3 of 5 requests left today/u)).toBeTruthy()
    const pending = await screen.findByRole('button', { name: cardNamed(DUNE.title) })
    // Its scores come with its own details, read after the list.
    expect(await within(pending).findByText('Meta')).toBeTruthy()
    expect(within(pending).getByText(REQUESTS_COPY.statuses.searching.label)).toBeTruthy()

    await fireEvent.press(screen.getByLabelText(REQUESTS_COPY.showPage(REQUESTS_COPY.pages.added)))
    expect(await screen.findByText(REQUESTS_COPY.requests.none.added)).toBeTruthy()
  })
})

describe("An upcoming title's page on a phone or tablet", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRequests = NO_REQUESTS
    mockDetails = DETAILS
    mockHolding = { status: null, libraryItemId: null }
    mockParams.mockReturnValue({
      [APP_ROUTE_PARAMS.type]: DUNE.type,
      [APP_ROUTE_PARAMS.tmdbId]: DUNE.tmdbId,
    })
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  it('leads to the title in its library in place of the button once one holds it', async () => {
    mockHolding = { status: REQUEST_STATUSES.downloaded, libraryItemId: 40 }
    await renderScreen({ ui: <ComingSoonTitle /> })
    await fireEvent.press(
      await screen.findByRole('button', { name: REQUESTS_COPY.request.inLibrary }),
    )
    expect(mockPush).toHaveBeenCalledWith(hrefOf(itemTarget(40)))
    expect(screen.queryByRole('button', { name: REQUESTS_COPY.request.request })).toBeNull()
    expect(mockAsked).not.toHaveBeenCalled()
  })

  it('describes the title and asks for it, then says where the request stands', async () => {
    await renderScreen({ ui: <ComingSoonTitle /> })
    expect(await screen.findByText(DETAILS.summary ?? '')).toBeTruthy()
    expect(await screen.findByText('3 of 5 requests left today')).toBeTruthy()

    await fireEvent.press(
      await screen.findByRole('button', { name: REQUESTS_COPY.request.request }),
    )
    expect(mockAsked).toHaveBeenCalledWith({ type: DUNE.type, tmdbId: DUNE.tmdbId })
    expect(
      await screen.findByText(new RegExp(`^${REQUESTS_COPY.statuses.searching.label}: `, 'u')),
    ).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: REQUESTS_COPY.request.requested })).toBeTruthy()
  })

  it("wears the badges a library's titles have, under the day it comes out", async () => {
    mockDetails = { ...DETAILS, ratings: COPPER_RATINGS }
    await renderScreen({ ui: <ComingSoonTitle /> })
    expect(
      await screen.findByLabelText('Metacritic: 81 out of 100. Weighted critic score.'),
    ).toBeTruthy()
    expect(
      screen.getByText(
        new RegExp(`^(${REQUESTS_COPY.release.out}|${REQUESTS_COPY.release.coming})$`, 'u'),
      ),
    ).toBeTruthy()
  })

  it('says so when the address names no title', async () => {
    mockParams.mockReturnValue({ [APP_ROUTE_PARAMS.type]: 'album', [APP_ROUTE_PARAMS.tmdbId]: '1' })
    await renderScreen({ ui: <ComingSoonTitle /> })
    expect(await screen.findByText(REQUESTS_COPY.notFound)).toBeTruthy()
  })
})
