import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  type ApiClient,
  DIRECTORS_COPY,
  FILMOGRAPHY_DEPARTMENTS,
  FILMOGRAPHY_STATES,
  type FilmographyEntry,
  PERSON_COPY,
  TIMELINE_COPY,
  type TitleRequests,
} from '@raven/core'
import type * as Native from '@raven/native'
import { fireEvent, screen } from '@testing-library/react-native'

import { APP_ROUTES, APP_ROUTE_PARAMS } from '@/routes'
import { Item } from '@/screens/Item'
import { Person } from '@/screens/Person'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { useReduceMotion } from '@/stores/reduceMotion'
import { NAS } from '@/test/homeServer'
import { BUSBOYS, itemApi } from '@/test/itemServer'
import type * as NavigationFocus from '@/test/navigationFocus'
import {
  askedFor,
  leaveTestScreen,
  resetTestScreen,
  returnToTestScreen,
} from '@/test/navigationFocus'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { BUSBOYS_ENTRY, MARK_KIMBALL, NIGHT_SHIFT } from '@/test/personServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

const NO_REQUESTS: TitleRequests = {
  requests: [],
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
}

const mockPush = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({}))
const mockPerson: { entries: FilmographyEntry[] } = { entries: [NIGHT_SHIFT, BUSBOYS_ENTRY] }
const mockApi = jest.fn((): ApiClient => ({
  ...itemApi(),
  getPerson: async () => ({
    ...MARK_KIMBALL,
    filmography: {
      state: FILMOGRAPHY_STATES.ready,
      fetchedAt: '2026-12-01T00:00:00.000Z',
      entries: mockPerson.entries,
    },
  }),
  listRequests: async () => NO_REQUESTS,
}))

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
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams(),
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

// The labels of whatever on screen asks for the remote's focus.
const preferred = (): string[] =>
  screen
    .queryAllByRole('button')
    .filter((node) => !!node.props.hasTVPreferredFocus)
    .map((node) => node.props.accessibilityLabel)

// The client this test's screen reads through.
const shown = { client: createScreenClient() }

type RenderProps = { ui: Parameters<typeof renderScreen>[0]['ui']; id: number }

const renderWith = async ({ ui, id }: RenderProps) => {
  mockParams.mockReturnValue({ [APP_ROUTE_PARAMS.id]: String(id) })
  shown.client = createScreenClient()
  return renderScreen({ ui, client: shown.client })
}

describe("A cast member's page on a TV", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    resetTestScreen()
    mockPerson.entries = [NIGHT_SHIFT, BUSBOYS_ENTRY]
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    useReduceMotion.setState({ isReduced: true })
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  afterEach(() => untilIdle(shown.client))

  it("opens a cast member's page on select, and Back lands on them again", async () => {
    await renderWith({ ui: <Item />, id: BUSBOYS.id })
    const person = await screen.findByRole('button', { name: 'Mark Kimball, Rudy / Director' })
    await fireEvent(person, NATIVE_EVENTS.focus)
    await fireEvent.press(person)
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: APP_ROUTES.person,
      params: {
        [APP_ROUTE_PARAMS.id]: '1',
        [APP_ROUTE_PARAMS.credits]: FILMOGRAPHY_DEPARTMENTS.acting,
      },
    })

    await leaveTestScreen()
    await returnToTestScreen()
    expect(askedFor()).toContain('Mark Kimball, Rudy / Director')
  })

  it("opens a director's page from under the title, and Back lands on their name again", async () => {
    await renderWith({ ui: <Item />, id: BUSBOYS.id })
    const label = DIRECTORS_COPY.person('Mark Kimball')
    const director = await screen.findByRole('link', { name: label })
    // The page still opens on its first action, never on the name above it.
    expect(director.props.hasTVPreferredFocus).not.toBe(true)
    await fireEvent(director, NATIVE_EVENTS.focus)
    await fireEvent.press(director)
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: APP_ROUTES.person,
      params: {
        [APP_ROUTE_PARAMS.id]: '1',
        [APP_ROUTE_PARAMS.credits]: FILMOGRAPHY_DEPARTMENTS.directing,
      },
    })

    await leaveTestScreen()
    await returnToTestScreen()
    expect(askedFor()).toContain(label)
  })

  it('opens on the lit view, and a film on the timeline opens its page and takes the remote back', async () => {
    await renderWith({ ui: <Person />, id: MARK_KIMBALL.id })

    expect(await screen.findByRole('header', { name: PERSON_COPY.filmography })).toBeTruthy()
    expect(preferred()).toEqual([TIMELINE_COPY.views.timeline])
    expect(screen.getByText('Above the line: Directed. Below it: Acted in.')).toBeTruthy()

    const label = `${NIGHT_SHIFT.title}, TBA · as Cook`
    const film = screen.getByRole('button', { name: label })
    await fireEvent(film, NATIVE_EVENTS.focus)
    expect(preferred()).toEqual([])
    await fireEvent.press(film)
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: APP_ROUTES.comingSoonTitle,
      params: {
        [APP_ROUTE_PARAMS.type]: NIGHT_SHIFT.type,
        [APP_ROUTE_PARAMS.tmdbId]: NIGHT_SHIFT.tmdbId,
      },
    })
    await leaveTestScreen()
    await returnToTestScreen()
    expect(askedFor()).toContain(label)
  })

  it('switches to their films by kind of work, and draws more rows as the remote goes down', async () => {
    mockPerson.entries = Array.from({ length: 60 }, (_, index) => ({
      ...NIGHT_SHIFT,
      tmdbId: String(index),
      title: `Film ${index}`,
    }))
    await renderWith({ ui: <Person />, id: MARK_KIMBALL.id })
    await fireEvent.press(await screen.findByRole('button', { name: TIMELINE_COPY.views.films }))
    const film = (index: number) => screen.queryByText(`Film ${index}`)
    expect(film(0)).toBeTruthy()
    expect(film(59)).toBeNull()
    // A card's focus bubbles up to the row that holds it, which the test renderer leaves out.
    const row = screen.getByRole('button', { name: 'Film 21' }).parent
    if (row === null) throw new Error('No row round the card')
    await fireEvent(row, NATIVE_EVENTS.focus)
    expect(film(48)).toBeTruthy()
  })
})
