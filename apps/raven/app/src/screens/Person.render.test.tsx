import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  type ApiClient,
  CREDIT_JOBS,
  DIRECTORS_COPY,
  FILMOGRAPHY_DEPARTMENTS,
  type FilmographyDepartment,
  ITEM_TYPES,
  FILMOGRAPHY_STATES,
  PERSON_COPY,
  PERSON_VIEWS,
  type PersonDetails,
  REQUEST_STATUSES,
  TIMELINE_COPY,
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
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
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
    {
      personId: 8,
      name: 'Denis Villeneuve',
      job: CREDIT_JOBS.director,
      role: 'Director',
      photoVersion: null,
    },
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
  getRequestHolding: async () => ({ status: null, libraryItemId: null }),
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

type PersonHrefProps = { personId: number; department: FilmographyDepartment }

const personHref = ({ personId, department }: PersonHrefProps) => ({
  pathname: APP_ROUTES.person,
  params: { [APP_ROUTE_PARAMS.id]: String(personId), [APP_ROUTE_PARAMS.credits]: department },
})

const { acting, directing } = FILMOGRAPHY_DEPARTMENTS

describe("A cast member's page on a phone or tablet", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockServer.person = MARK_KIMBALL
    mockServer.requests = NO_REQUESTS
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  afterEach(() => untilIdle(shown.client))

  it("opens a cast member's page from a library title's page", async () => {
    await renderWith({ ui: <Item />, params: { [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) } })

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Mark Kimball, Rudy / Director' }),
    )
    expect(mockPush).toHaveBeenLastCalledWith(personHref({ personId: 1, department: acting }))
  })

  it("opens a director's page from under a movie's title, and a title still to come's", async () => {
    await renderWith({ ui: <Item />, params: { [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) } })
    await fireEvent.press(
      await screen.findByRole('link', { name: DIRECTORS_COPY.person('Mark Kimball') }),
    )
    expect(mockPush).toHaveBeenLastCalledWith(personHref({ personId: 1, department: directing }))
    await untilIdle(shown.client)
    await screen.unmount()

    await renderWith({
      ui: <ComingSoonTitle />,
      params: {
        [APP_ROUTE_PARAMS.type]: DUNE_DETAILS.type,
        [APP_ROUTE_PARAMS.tmdbId]: DUNE_DETAILS.tmdbId,
      },
    })
    await fireEvent.press(
      await screen.findByRole('link', { name: DIRECTORS_COPY.person('Denis Villeneuve') }),
    )
    expect(mockPush).toHaveBeenLastCalledWith(personHref({ personId: 8, department: directing }))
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
    expect(mockPush).toHaveBeenLastCalledWith(personHref({ personId: 9, department: acting }))
  })

  it('shows who they are, then their career by decade with what they did on each title', async () => {
    await renderWith({ ui: <Person />, params: { [APP_ROUTE_PARAMS.id]: '1' } })

    expect(await screen.findByRole('header', { name: MARK_KIMBALL.name })).toBeTruthy()
    expect(screen.getByText(`Acting · ${PERSON_COPY.titlesOnRaven(1)}`)).toBeTruthy()
    expect(
      screen.getByText(/^Born May 2, 1980 in Austin, Texas, USA · \d+ years old$/u),
    ).toBeTruthy()
    expect(screen.getByText(MARK_KIMBALL.profile?.biography ?? '')).toBeTruthy()
    expect(screen.getByRole('header', { name: '2020s' })).toBeTruthy()
    expect(screen.getByRole('header', { name: PERSON_COPY.undated })).toBeTruthy()
    expect(screen.getByText('Directed')).toBeTruthy()
    expect(screen.getByText('as Rudy')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: `${BUSBOYS.title}, 2026 · Directed · as Rudy` }),
    ).toBeTruthy()
    expect(screen.queryByText('The Late Show')).toBeNull()
  })

  it('switches to their films, on the work their name was pressed for, and keeps the pick', async () => {
    await renderWith({
      ui: <Person />,
      params: { [APP_ROUTE_PARAMS.id]: '1', [APP_ROUTE_PARAMS.credits]: directing },
    })
    await fireEvent.press(await screen.findByRole('button', { name: TIMELINE_COPY.views.films }))
    expect(useAppPrefs.getState().personView).toBe(PERSON_VIEWS.films)
    expect(
      screen.getByRole('button', { name: 'Directing, 1' }).props.accessibilityState,
    ).toMatchObject({ selected: true })
    expect(screen.queryByText(NIGHT_SHIFT.title)).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Acting, 2' }))
    expect(screen.getByText(NIGHT_SHIFT.title)).toBeTruthy()
    expect(screen.getByText('2026 · Rudy')).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: TIMELINE_COPY.views.timeline }))
    expect(screen.getByRole('header', { name: '2020s' })).toBeTruthy()
  })

  it('gives someone who only acts a timeline with no chips, and their films no buttons', async () => {
    mockServer.person = {
      ...MARK_KIMBALL,
      filmography: {
        state: FILMOGRAPHY_STATES.ready,
        fetchedAt: '2026-12-01T00:00:00.000Z',
        entries: [NIGHT_SHIFT],
      },
    }
    await renderWith({ ui: <Person />, params: { [APP_ROUTE_PARAMS.id]: '1' } })
    expect(await screen.findByText('as Cook')).toBeTruthy()
    expect(screen.queryByText('Acted')).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: TIMELINE_COPY.views.films }))
    expect(screen.queryByRole('button', { name: 'Acting, 1' })).toBeNull()
    expect(screen.getByText(NIGHT_SHIFT.title)).toBeTruthy()
  })

  it('opens a title raven holds on its page, and one it does not on its Requests page', async () => {
    await renderWith({ ui: <Person />, params: { [APP_ROUTE_PARAMS.id]: '1' } })

    await fireEvent.press(
      await screen.findByRole('button', { name: `${BUSBOYS.title}, 2026 · Directed · as Rudy` }),
    )
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: APP_ROUTES.item,
      params: { [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) },
    })

    await fireEvent.press(
      screen.getByRole('button', { name: `${NIGHT_SHIFT.title}, TBA · as Cook` }),
    )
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
      await screen.findByRole('button', { name: `${NIGHT_SHIFT.title}, TBA · as Cook, Requested` }),
    ).toBeTruthy()
  })

  it('says a person the server does not know is not there', async () => {
    await renderWith({ ui: <Person />, params: { [APP_ROUTE_PARAMS.id]: 'nobody' } })

    expect(await screen.findByText(PERSON_SCREEN_COPY.missing)).toBeTruthy()
  })
})
