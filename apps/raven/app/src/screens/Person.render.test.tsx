import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  type ApiClient,
  CREDIT_JOBS,
  ITEM_TYPES,
  PERSON_COPY,
  type PersonDetails,
  REQUEST_STATUSES,
  type TitleRequests,
  type UpcomingDetails,
} from '@raven/core'
import type * as Native from '@raven/native'
import { fireEvent, screen } from '@testing-library/react-native'

import { APP_ROUTES, APP_ROUTE_PARAMS } from '@/routes'
import { ComingSoonTitle } from '@/screens/ComingSoonTitle'
import { Item } from '@/screens/Item'
import { PERSON_SCREEN_COPY } from '@/screens/copy'
import { Person } from '@/screens/Person'
import { useActiveServer } from '@/stores/activeServer'
import { NAS } from '@/test/homeServer'
import { BUSBOYS, itemApi } from '@/test/itemServer'
import { MARK_KIMBALL, NIGHT_SHIFT } from '@/test/personServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

// A film still to come whose cast TMDB names.
const DUNE_DETAILS: UpcomingDetails = {
  type: ITEM_TYPES.movie,
  tmdbId: '693134',
  title: 'Dune: Part Three',
  released: '2026-12-18',
  poster: null,
  backdrop: null,
  summary: 'Paul walks the golden path.',
  tagline: null,
  genres: [],
  runtime: null,
  credits: [
    { personId: 9, name: 'Zendaya', job: CREDIT_JOBS.cast, role: 'Chani', photoVersion: null },
  ],
  metacritic: null,
  ratings: [],
}

const NO_REQUESTS: TitleRequests = {
  requests: [],
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
}

const NIGHT_SHIFT_REQUESTED: TitleRequests = {
  ...NO_REQUESTS,
  requests: [
    {
      type: NIGHT_SHIFT.type,
      tmdbId: NIGHT_SHIFT.tmdbId,
      title: NIGHT_SHIFT.title,
      status: REQUEST_STATUSES.searching,
      requestedAt: '2026-11-20T15:00:00.000Z',
      isMine: true,
      isHeld: false,
      libraryItemId: null,
    },
  ],
}

const mockPush = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({}))
const mockServer: { person: PersonDetails; requests: TitleRequests } = {
  person: MARK_KIMBALL,
  requests: NO_REQUESTS,
}
const mockApi = jest.fn((): ApiClient => ({
  ...itemApi(),
  getPerson: async () => mockServer.person,
  getUpcomingDetails: async () => DUNE_DETAILS,
  listRequests: async () => mockServer.requests,
  getRequestHolding: async () => ({ status: null }),
}))

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true }),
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

// The client this test's screen reads through.
const shown = { client: createScreenClient() }

type RenderProps = { ui: Parameters<typeof renderScreen>[0]['ui']; params: Record<string, string> }

const renderWith = async ({ ui, params }: RenderProps) => {
  mockParams.mockReturnValue(params)
  shown.client = createScreenClient()
  return renderScreen({ ui, client: shown.client })
}

const personHref = (personId: number) => ({
  pathname: APP_ROUTES.person,
  params: { [APP_ROUTE_PARAMS.id]: String(personId) },
})

describe("A cast member's page on a phone or tablet", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockServer.person = MARK_KIMBALL
    mockServer.requests = NO_REQUESTS
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  afterEach(() => untilIdle(shown.client))

  it("opens a cast member's page from a library title's page", async () => {
    await renderWith({ ui: <Item />, params: { [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) } })

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Mark Kimball, Rudy / Director' }),
    )
    expect(mockPush).toHaveBeenLastCalledWith(personHref(1))
  })

  it("opens a cast member's page from a title still to come", async () => {
    await renderWith({
      ui: <ComingSoonTitle />,
      params: {
        [APP_ROUTE_PARAMS.type]: DUNE_DETAILS.type,
        [APP_ROUTE_PARAMS.tmdbId]: DUNE_DETAILS.tmdbId,
      },
    })

    await fireEvent.press(await screen.findByRole('button', { name: 'Zendaya, Chani' }))
    expect(mockPush).toHaveBeenLastCalledWith(personHref(9))
  })

  it('shows who they are, then their filmography by kind of work', async () => {
    await renderWith({ ui: <Person />, params: { [APP_ROUTE_PARAMS.id]: '1' } })

    expect(await screen.findByRole('header', { name: MARK_KIMBALL.name })).toBeTruthy()
    expect(screen.getByText(`Acting · ${PERSON_COPY.titlesOnRaven(1)}`)).toBeTruthy()
    expect(
      screen.getByText(/^Born May 2, 1980 in Austin, Texas, USA · \d+ years old$/u),
    ).toBeTruthy()
    expect(screen.getByText(MARK_KIMBALL.profile?.biography ?? '')).toBeTruthy()
    expect(screen.getByRole('header', { name: PERSON_COPY.departments.acting })).toBeTruthy()
    expect(screen.getByRole('header', { name: PERSON_COPY.departments.directing })).toBeTruthy()
    expect(screen.queryByText('The Late Show')).toBeNull()
  })

  it('opens a title raven holds on its page, and one it does not on its Requests page', async () => {
    await renderWith({ ui: <Person />, params: { [APP_ROUTE_PARAMS.id]: '1' } })

    const [busboys] = await screen.findAllByRole('button', { name: BUSBOYS.title })
    if (busboys === undefined) throw new Error('No Busboys card')
    await fireEvent.press(busboys)
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: APP_ROUTES.item,
      params: { [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) },
    })

    await fireEvent.press(screen.getByRole('button', { name: NIGHT_SHIFT.title }))
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: APP_ROUTES.comingSoonTitle,
      params: {
        [APP_ROUTE_PARAMS.type]: NIGHT_SHIFT.type,
        [APP_ROUTE_PARAMS.tmdbId]: NIGHT_SHIFT.tmdbId,
      },
    })
  })

  it('checks a title raven does not hold once it is requested', async () => {
    mockServer.requests = NIGHT_SHIFT_REQUESTED
    await renderWith({ ui: <Person />, params: { [APP_ROUTE_PARAMS.id]: '1' } })

    expect(
      await screen.findByRole('button', { name: `${NIGHT_SHIFT.title}, Requested` }),
    ).toBeTruthy()
  })

  it('says a person the server does not know is not there', async () => {
    await renderWith({ ui: <Person />, params: { [APP_ROUTE_PARAMS.id]: 'nobody' } })

    expect(await screen.findByText(PERSON_SCREEN_COPY.missing)).toBeTruthy()
  })
})
