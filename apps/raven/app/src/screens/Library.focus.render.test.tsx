import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  APP_CLIENT_CALLS,
  type Library as LibraryRecord,
  MEDIA_SORTS,
  type PosterEntry,
  JUMP_SCALE_LABELS,
  LIBRARY_VIEWS,
  LISTING_PAGE,
  SORT_FIELD_LABELS,
  sortFieldsFor,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import { type AppServer, REMOTE_KEYS } from '@raven/native/headless'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import { ActionSheetIOS, FlatList, StyleSheet } from 'react-native'

import { APP_ROUTE_PARAMS, APP_ROUTES } from '@/routes'
import { Library } from '@/screens/Library'
import { useActiveServer } from '@/stores/activeServer'
import { useLibraryViews } from '@/stores/libraryViews'
import { useReduceMotion } from '@/stores/reduceMotion'
import { useDownloads } from '@/stores/downloads'
import {
  DONE_STATUS,
  SEASON_GROUP,
  SERIES_LIBRARY,
  recordOf,
  videoEntryOf,
} from '@/test/downloadFixtures'
import { FILMS, NAS, SERIES } from '@/test/homeServer'
import {
  ARCHIVE,
  BUSBOYS,
  FILM_DECADES,
  FILM_SEARCHES,
  GROUPED_FILMS,
  NIGHT_SAGA,
  NIGHT_TRAIN_IN_PROGRESS,
  archiveTitleAt,
  libraryApi,
  libraryPath,
  pagePath,
} from '@/test/libraryServer'
import type * as NavigationFocus from '@/test/navigationFocus'
import {
  askedFor,
  leaveTestScreen,
  resetTestScreen,
  returnToTestScreen,
} from '@/test/navigationFocus'
import { heldAnswer } from '@/test/heldAnswer'
import { renderScreen } from '@/test/renderScreen'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import type * as TvRemote from '@/test/tvRemote'
import { pressRemote } from '@/test/tvRemote'

const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.id]: String(FILMS.id),
}))
// What the server heard, and the libraries it answers with in place of its own, per test.
const mockServer: {
  requests: string[]
  libraries: LibraryRecord[]
  inProgress: PosterEntry[]
  isUnfiltered: boolean
  reads: (path: string) => Promise<void>
} = {
  requests: [],
  libraries: [],
  inProgress: [],
  isUnfiltered: false,
  reads: async () => undefined,
}
const mockApi = jest.fn((_server: AppServer) =>
  libraryApi({
    record: (path) => {
      mockServer.requests = [...mockServer.requests, path]
    },
    libraries: () => mockServer.libraries,
    inProgress: () => mockServer.inProgress,
    isUnfiltered: () => mockServer.isUnfiltered,
    reads: (path) => mockServer.reads(path),
  }),
)

// The layouts pick their variant once, as they load, so the TV is set before anything does.
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const platform = jest.requireActual<{ default: object }>(
    'react-native/Libraries/Utilities/Platform',
  )
  Object.defineProperty(platform.default, 'isTV', { get: () => true })
  return platform
})
jest.mock('react-native/Libraries/Components/TV/TVEventHandler', () =>
  jest.requireActual<typeof TvRemote>('@/test/tvRemote').tvEventHandlerMock(),
)
const mockDismissTo = jest.fn()
jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
    dismissTo: mockDismissTo,
  }),
  useLocalSearchParams: () => mockParams(),
}))
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)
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

const SHOW_TITLES = ['Ashfall', 'The Beacon', 'Saltmarsh'] as const
const FILM_TITLES = ['Ashfall Gate', 'Busboys', 'Night Train'] as const

type TitleOfProps = { label: string | undefined; titles: readonly string[] }

// The title of `titles` a card's label opens with, before the value it is sorted by; none for any other button.
const titleOf = ({ label, titles }: TitleOfProps): string | undefined =>
  titles.find((title) => label === title || label?.startsWith(`${title}, `))

// The cards among `titles` that ask for the remote's focus.
const preferred = (titles: readonly string[]): string[] =>
  screen
    .getAllByRole('button')
    .filter((card) => card.props.hasTVPreferredFocus === true)
    .flatMap((card) => titleOf({ label: card.props.accessibilityLabel, titles }) ?? [])

// The page open now, by its tab's label.
const openTab = (name: string) => within(screen.getByRole('button', { name, selected: true }))

// Films' films as the grid lists them, in order.
const filmsShown = (): string[] =>
  screen
    .getAllByRole('button')
    .flatMap((card) => titleOf({ label: card.props.accessibilityLabel, titles: FILM_TITLES }) ?? [])

// Each library's name, by its id, as its header says it.
const LIBRARY_NAMES: Record<string, string> = {
  [String(FILMS.id)]: FILMS.name,
  [String(SERIES.id)]: SERIES.name,
  [String(ARCHIVE.id)]: ARCHIVE.name,
}

// The TV's list waits for the height left under the header, which jest never lays out.
const layOut = async () => {
  await screen.findByRole('header', {
    name: LIBRARY_NAMES[mockParams()[APP_ROUTE_PARAMS.id] ?? ''] ?? '',
  })
  const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 1920, height: 800 } } }
  // One at a time: each event is an act() of its own, and they may not overlap.
  await screen.container
    .queryAll((node) => typeof node.props.onLayout === 'function')
    .reduce<Promise<void>>(async (before, node) => {
      await before
      await fireEvent(node, NATIVE_EVENTS.layout, layout)
    }, Promise.resolve())
}

type RenderLibraryProps = { id: number }

const renderLibrary = async ({ id }: RenderLibraryProps) => {
  mockParams.mockReturnValue({ [APP_ROUTE_PARAMS.id]: String(id) })
  const rendered = await renderScreen({ ui: <Library /> })
  await layOut()
  return rendered
}

// A little longer than a returning card waits before its last ask.
const PAST_LAST_ASK_MS = 450

const waitPastLastAsk = async (): Promise<void> =>
  act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, PAST_LAST_ASK_MS)
      }),
  )

describe('Library on a TV', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockServer.requests = []
    mockServer.libraries = []
    mockServer.inProgress = []
    mockServer.isUnfiltered = false
    mockServer.reads = async () => undefined
    resetTestScreen()
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    useLibraryViews.setState({
      choices: {
        [`${NAS.id}/${FILMS.id}`]: { sort: MEDIA_SORTS.title },
        [`${NAS.id}/${SERIES.id}`]: { sort: MEDIA_SORTS.title },
      },
    })
  })

  it('lists no Downloads page, whatever a download store holds', async () => {
    useDownloads.setState({
      entries: recordOf([
        {
          ...videoEntryOf({
            id: 1,
            status: DONE_STATUS,
            group: { ...SEASON_GROUP, library: { ...SERIES_LIBRARY, id: FILMS.id } },
          }),
          serverId: NAS.id,
        },
      ]),
    })
    await renderLibrary({ id: FILMS.id })
    expect(await screen.findByRole('button', { name: 'Show Favourites' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Show Downloads' })).toBeNull()
    useDownloads.setState({ entries: {} })
  })

  it("shows raven's loading mark, never a line of words, while the library's videos are read", async () => {
    const answer = heldAnswer()
    const listing = `${libraryPath({ call: APP_CLIENT_CALLS.getMediaIndex, library: FILMS })}?`
    mockServer.reads = (path) => (path.startsWith(listing) ? answer.answer : Promise.resolve())
    await renderLibrary({ id: FILMS.id })
    expect(await screen.findByRole('progressbar', { name: 'Gathering the videos' })).toBeTruthy()
    expect(screen.queryByText('Gathering the videos')).toBeNull()

    answer.release()
    expect(await screen.findByRole('button', { name: 'Night Train' })).toBeTruthy()
    expect(screen.queryByRole('progressbar', { name: 'Gathering the videos' })).toBeNull()
  })

  it('focuses the best rated when this device has no sort preference', async () => {
    useLibraryViews.setState({ choices: {} })
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    expect(preferred(FILM_TITLES)).toEqual(['Busboys'])
    expect(screen.getByRole('button', { name: 'Sort: Rating, Highest first' })).toBeTruthy()
  })

  it('puts focus on the first card as it opens, and on no other', async () => {
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    expect(preferred(FILM_TITLES)).toEqual(['Ashfall Gate'])
  })

  it('puts the way Home first, at the top left, without taking the opening focus', async () => {
    mockDismissTo.mockClear()
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    const [first] = screen.getAllByRole('button')
    if (first === undefined) throw new Error('No button')
    expect(first.props.accessibilityLabel).toBe('Home')
    expect(first.props.hasTVPreferredFocus).not.toBe(true)

    await fireEvent(first, NATIVE_EVENTS.focus)
    expect(preferred(FILM_TITLES)).toEqual(['Ashfall Gate'])

    await fireEvent.press(first)
    expect(mockDismissTo).toHaveBeenCalledWith(APP_ROUTES.home)
  })

  it('has no search box of its own, a TV searching from Home, and opens on its first card', async () => {
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    expect(screen.queryByLabelText('Search Films')).toBeNull()
    expect(preferred(FILM_TITLES)).toEqual(['Ashfall Gate'])
  })

  it('writes each title under its poster', async () => {
    await renderLibrary({ id: FILMS.id })
    expect(await screen.findByRole('button', { name: /Ashfall Gate/u })).toBeTruthy()
    expect(screen.getByText('Ashfall Gate')).toBeTruthy()
  })

  it('grows the focused card and rings it, as Home does', async () => {
    useReduceMotion.setState({ isReduced: true })
    await renderLibrary({ id: FILMS.id })
    const card = await screen.findByRole('button', { name: 'Busboys' })
    const scaleOf = () => {
      const [face] = card.children
      if (typeof face !== 'object' || face === null) throw new Error('No card face')
      return StyleSheet.flatten(face.props.style)?.transform ?? null
    }
    expect(scaleOf()).toEqual([{ scale: 1 / 1.08 }])
    await fireEvent(card, NATIVE_EVENTS.focus)
    expect(scaleOf()).toEqual([{ scale: 1 }])
  })

  it("moves focus to the first show under a letter from the jump row, as the web's strip jumps", async () => {
    await renderLibrary({ id: SERIES.id })
    await screen.findByRole('button', { name: 'Saltmarsh' })
    expect(preferred(SHOW_TITLES)).toEqual(['Ashfall'])

    const row = within(screen.getByLabelText('Jump to a letter'))
    expect(row.getByRole('button', { name: 'C' }).props.accessibilityState!.disabled).toBe(true)
    await fireEvent.press(row.getByRole('button', { name: 'B' }))
    expect(askedFor()).toEqual(['The Beacon'])
    expect(preferred(SHOW_TITLES)).toEqual([])
  })

  it('draws no card before the list has its height, so the first card takes focus as it mounts', async () => {
    mockParams.mockReturnValue({ [APP_ROUTE_PARAMS.id]: String(FILMS.id) })
    await renderScreen({ ui: <Library /> })
    await screen.findByRole('header', { name: 'Films' })
    expect(screen.queryByRole('button', { name: 'Ashfall Gate' })).toBeNull()
    await layOut()
    expect(await screen.findByRole('button', { name: 'Ashfall Gate' })).toBeTruthy()
    expect(preferred(FILM_TITLES)).toEqual(['Ashfall Gate'])
  })

  it('asks for the focus on every jump, the same card twice included', async () => {
    await renderLibrary({ id: SERIES.id })
    await screen.findByRole('button', { name: 'Saltmarsh' })
    const row = within(screen.getByLabelText('Jump to a letter'))

    await fireEvent.press(row.getByRole('button', { name: 'B' }))
    await fireEvent.press(row.getByRole('button', { name: 'B' }))
    await fireEvent.press(row.getByRole('button', { name: 'S' }))
    expect(askedFor()).toEqual(['The Beacon', 'The Beacon', 'Saltmarsh'])
  })

  it('asks once per jump, not again when the card jumped to mounts afresh', async () => {
    mockServer.libraries = [GROUPED_FILMS]
    // A library opens on its grid; the grouped view is picked here.
    useLibraryViews.setState({
      choices: {
        [`${NAS.id}/${FILMS.id}`]: { view: LIBRARY_VIEWS.grouped, sort: MEDIA_SORTS.title },
      },
    })
    await renderLibrary({ id: FILMS.id })
    const bucket = await screen.findByRole('button', { name: '1080p, 3 videos' })
    const row = within(screen.getByLabelText('Jump to a letter'))

    await fireEvent.press(row.getByRole('button', { name: 'B' }))
    expect(await screen.findByRole('button', { name: 'Busboys' })).toBeTruthy()
    expect(askedFor()).toEqual(['Busboys'])

    await fireEvent.press(bucket)
    expect(screen.queryByRole('button', { name: 'Busboys' })).toBeNull()
    await fireEvent.press(bucket)
    expect(screen.getByRole('button', { name: 'Busboys' })).toBeTruthy()
    expect(askedFor()).toEqual(['Busboys'])
  })

  it('leaves the focus on the toolbar when the sort changes after a jump', async () => {
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    const row = within(screen.getByLabelText('Jump to a letter'))
    await fireEvent.press(row.getByRole('button', { name: 'B' }))
    expect(askedFor()).toEqual(['Busboys'])

    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Title, A to Z' }))
    await fireEvent.press(
      within(screen.getByLabelText('Sort')).getByRole('button', { name: SORT_FIELD_LABELS.added }),
    )
    expect(
      await screen.findByRole('button', { name: 'Sort: Date added, Newest first' }),
    ).toBeTruthy()
    await fireEvent(screen.getByLabelText('Sort'), NATIVE_EVENTS.requestClose)
    await waitFor(() => expect(filmsShown()).toEqual(['Busboys', 'Night Train', 'Ashfall Gate']))
    // Each poster says the day it is sorted by with its name.
    expect(screen.getByRole('button', { name: /^Busboys, Added / })).toBeTruthy()
    expect(preferred(FILM_TITLES)).toEqual([])
    expect(askedFor()).toEqual(['Busboys'])

    // The newest first now: the rail runs by month and year, and its one month holds Busboys first.
    await fireEvent.press(
      within(screen.getByLabelText(JUMP_SCALE_LABELS.added)).getByRole('button', {
        name: 'October 2026',
      }),
    )
    expect(askedFor()).toEqual(['Busboys', expect.stringMatching(/^Busboys, Added /)])
  })

  it('takes the opening focus off the first card once anything in the grid has the focus', async () => {
    await renderLibrary({ id: FILMS.id })
    const first = await screen.findByRole('button', { name: 'Ashfall Gate' })
    expect(preferred(FILM_TITLES)).toEqual(['Ashfall Gate'])
    await fireEvent(first, NATIVE_EVENTS.focus)
    expect(preferred(FILM_TITLES)).toEqual([])
  })

  it('lets the opening focus go once the header has had it, before any card did', async () => {
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    // A control's focus bubbles up to the header that holds it, as the Sort chip's does.
    const header = screen.getByRole('header', { name: 'Films' }).parent
    if (header === null) throw new Error('No header')
    await fireEvent(header, NATIVE_EVENTS.focus)
    expect(preferred(FILM_TITLES)).toEqual([])
  })

  it('picks a sort from a focusable list rather than a sheet, which stays open and turns the one in use round', async () => {
    const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })

    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Title, A to Z' }))
    const list = within(screen.getByLabelText('Sort'))
    const options = list.getAllByRole('button')
    expect(options.map((option) => option.props.accessibilityLabel)).toEqual(
      sortFieldsFor(FILMS.settings.kind).map((field) => SORT_FIELD_LABELS[field]),
    )
    expect(
      options
        .filter((option) => option.props.hasTVPreferredFocus === true)
        .map((option) => option.props.accessibilityLabel),
    ).toEqual([SORT_FIELD_LABELS.title])

    await fireEvent.press(list.getByRole('button', { name: SORT_FIELD_LABELS.added }))
    expect(sheet).not.toHaveBeenCalled()
    expect(
      await screen.findByRole('button', { name: 'Sort: Date added, Newest first' }),
    ).toBeTruthy()
    await waitFor(() =>
      expect(
        mockServer.requests.includes(
          libraryPath({
            call: APP_CLIENT_CALLS.getMediaIndex,
            library: FILMS,
            sort: MEDIA_SORTS.added,
          }),
        ),
      ).toBe(true),
    )

    await fireEvent.press(
      within(screen.getByLabelText('Sort')).getByRole('button', { name: SORT_FIELD_LABELS.added }),
    )
    expect(
      await screen.findByRole('button', { name: 'Sort: Date added, Oldest first' }),
    ).toBeTruthy()
    await fireEvent(screen.getByLabelText('Sort'), NATIVE_EVENTS.requestClose)
    expect(screen.queryByLabelText('Sort')).toBeNull()
  })

  it('takes the focus back to the card a page was opened from, and to no other', async () => {
    await renderLibrary({ id: FILMS.id })
    const card = await screen.findByRole('button', { name: 'Night Train' })
    await fireEvent(card, NATIVE_EVENTS.focus)
    await fireEvent.press(card)
    await leaveTestScreen()
    expect(askedFor()).toEqual([])
    await returnToTestScreen()
    // Once as the screen comes to the front, again as the transition that reveals it ends.
    expect(askedFor()).toEqual(['Night Train', 'Night Train'])
    expect(preferred(FILM_TITLES)).toEqual([])
  })

  it('asks a last time while the screen stays in front', async () => {
    await renderLibrary({ id: FILMS.id })
    const card = await screen.findByRole('button', { name: 'Night Train' })
    await fireEvent.press(card)
    await leaveTestScreen()
    await returnToTestScreen()
    await waitPastLastAsk()
    expect(askedFor()).toEqual(['Night Train', 'Night Train', 'Night Train'])
  })

  it('asks no last time once the remote is pressed within the wait, which has moved on', async () => {
    await renderLibrary({ id: FILMS.id })
    const card = await screen.findByRole('button', { name: 'Night Train' })
    await fireEvent.press(card)
    await leaveTestScreen()
    await returnToTestScreen()
    await pressRemote({ key: REMOTE_KEYS.right })
    await waitPastLastAsk()
    expect(askedFor()).toEqual(['Night Train', 'Night Train'])
  })

  it('asks no last time once another screen covers it within the wait', async () => {
    await renderLibrary({ id: FILMS.id })
    const card = await screen.findByRole('button', { name: 'Night Train' })
    await fireEvent.press(card)
    await leaveTestScreen()
    await returnToTestScreen()
    await leaveTestScreen()
    await waitPastLastAsk()
    // Asked from behind the screen on top, the card took the remote off Android TV's screen.
    expect(askedFor()).toEqual(['Night Train', 'Night Train'])
  })

  it('takes it back to a card of the list view too', async () => {
    useLibraryViews
      .getState()
      .choose({ serverId: NAS.id, libraryId: FILMS.id, change: { view: LIBRARY_VIEWS.list } })
    await renderLibrary({ id: FILMS.id })
    const card = await screen.findByRole('button', { name: 'Busboys' })
    await fireEvent.press(card)
    await leaveTestScreen()
    await returnToTestScreen()
    // Once as the screen comes to the front, again as the transition that reveals it ends.
    expect(askedFor()).toEqual(['Busboys', 'Busboys'])
  })

  it('opens on Continue watching while something is in progress, its card first, one press from the library', async () => {
    mockServer.inProgress = [NIGHT_TRAIN_IN_PROGRESS]
    await renderLibrary({ id: FILMS.id })
    expect(await screen.findByRole('button', { name: 'Night Train' })).toBeTruthy()
    expect(openTab('Show In progress').getByText('1')).toBeTruthy()
    expect(preferred(FILM_TITLES)).toEqual(['Night Train'])
    expect(screen.queryByRole('button', { name: 'Ashfall Gate' })).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Show All' }))
    await layOut()
    expect(await screen.findByRole('button', { name: 'Ashfall Gate' })).toBeTruthy()
    expect(openTab('Show All').getByText(String(FILMS.itemCount))).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: 'Show In progress' }))
    await layOut()
    expect(openTab('Show In progress')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ashfall Gate' })).toBeNull()
  })

  it('narrows the library by what is picked in Filter, which stays open and says how many match', async () => {
    await renderLibrary({ id: FILMS.id })
    await fireEvent.press(await screen.findByRole('button', { name: 'Filter' }))
    const panel = within(screen.getByLabelText('Filters'))
    // The remote landing on a filter shows its choices beside it.
    await fireEvent(panel.getByRole('button', { name: 'Decade' }), NATIVE_EVENTS.focus)
    expect(panel.queryByRole('button', { name: 'Unwatched' })).toBeNull()
    await fireEvent.press(panel.getByRole('button', { name: FILM_DECADES.twenties.label }))

    expect(await panel.findByText('1 video matches')).toBeTruthy()
    await fireEvent(screen.getByLabelText('Filters'), NATIVE_EVENTS.requestClose)
    expect(screen.getByRole('button', { name: 'Filter: 1 on' })).toBeTruthy()
    expect(screen.getByText('1 of 3 videos')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Ashfall Gate' })).toBeNull())
    expect(screen.getByRole('button', { name: 'Night Train' })).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: 'Filter: 1 on' }))
    await fireEvent.press(
      within(screen.getByLabelText('Filters')).getByRole('button', { name: 'Clear all' }),
    )
    expect(await screen.findByRole('button', { name: 'Ashfall Gate' })).toBeTruthy()
  })

  it('offers no Filter where the server is too old to have any', async () => {
    mockServer.isUnfiltered = true
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    expect(screen.queryByRole('button', { name: 'Filter' })).toBeNull()
  })

  it('sorts and narrows In progress too, but never by whether it is watched', async () => {
    mockServer.inProgress = [
      NIGHT_TRAIN_IN_PROGRESS,
      { media: { ...BUSBOYS, position: 600 }, poster: null },
    ]
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })
    expect(filmsShown()).toEqual(['Night Train', 'Busboys'])

    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Last watched, Newest first' }))
    await fireEvent.press(
      within(screen.getByLabelText('Sort')).getByRole('button', { name: 'Title' }),
    )
    expect(filmsShown()).toEqual(['Busboys', 'Night Train'])
    await fireEvent(screen.getByLabelText('Sort'), NATIVE_EVENTS.requestClose)

    await fireEvent.press(await screen.findByRole('button', { name: 'Filter' }))
    const panel = within(screen.getByLabelText('Filters'))
    expect(panel.queryByRole('button', { name: 'Watched' })).toBeNull()
    await fireEvent.press(panel.getByRole('button', { name: FILM_DECADES.twenties.label }))
    await waitFor(() => expect(filmsShown()).toEqual(['Night Train']))
  })

  it('shows where a mark of the rail leads before going there, and goes on Left', async () => {
    await renderLibrary({ id: SERIES.id })
    await screen.findByRole('button', { name: 'Saltmarsh' })
    const rail = within(screen.getByLabelText('Jump to a letter'))
    await fireEvent(rail.getByRole('button', { name: 'A' }), NATIVE_EVENTS.focus)
    await fireEvent(rail.getByRole('button', { name: 'B' }), NATIVE_EVENTS.focus)
    expect(askedFor()).toEqual([])

    await pressRemote({ key: REMOTE_KEYS.left })
    expect(askedFor()).toEqual(['The Beacon'])
  })

  it('opens on the library when nothing is in progress, and still offers Continue watching', async () => {
    await renderLibrary({ id: FILMS.id })
    expect(await screen.findByRole('button', { name: 'Ashfall Gate' })).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: 'Show In progress' }))
    expect(await screen.findByText('Nothing in progress here yet.')).toBeTruthy()
  })

  it('opens on the library when handed a search, whatever is in progress', async () => {
    mockServer.inProgress = [NIGHT_TRAIN_IN_PROGRESS]
    mockParams.mockReturnValue({
      [APP_ROUTE_PARAMS.id]: String(FILMS.id),
      [APP_ROUTE_PARAMS.query]: FILM_SEARCHES.busboys,
    })
    await renderScreen({ ui: <Library /> })
    await layOut()
    expect(await screen.findByRole('button', { name: 'Busboys' })).toBeTruthy()
  })

  it("opens a movies library's sagas from a plate", async () => {
    await renderLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Night Train' })

    await fireEvent.press(screen.getByRole('button', { name: 'Show Sagas' }))
    await layOut()

    expect(await screen.findByRole('button', { name: NIGHT_SAGA.name })).toBeTruthy()
  })

  it('offers no sagas in a library of shows', async () => {
    await renderLibrary({ id: SERIES.id })
    await screen.findByRole('button', { name: 'Saltmarsh' })
    // A library of shows counts its shows, not their videos, and does not say its type.
    expect(screen.getByText(/^\d+ shows?$/u)).toBeTruthy()

    expect(screen.queryByRole('button', { name: 'Show Sagas' })).toBeNull()
  })

  it('jumps at once to a card whose page is not read, reads that page alone, and asks no focus before it is read', async () => {
    useLibraryViews.setState({
      choices: { [`${NAS.id}/${ARCHIVE.id}`]: { sort: MEDIA_SORTS.title } },
    })
    const scrolls = jest.spyOn(FlatList.prototype, 'scrollToOffset')
    await renderLibrary({ id: ARCHIVE.id })
    await screen.findByRole('button', { name: archiveTitleAt(0) })
    const pageOf = (offset: number) =>
      pagePath({
        call: APP_CLIENT_CALLS.listMediaPage,
        library: ARCHIVE,
        sort: MEDIA_SORTS.title,
        offset,
      })
    expect(mockServer.requests).not.toContain(pageOf(2 * LISTING_PAGE.size))

    // T's first film is at 152, on the third page; jest lays out no rows, so no card is read yet.
    const row = within(screen.getByLabelText('Jump to a letter'))
    await fireEvent.press(row.getByRole('button', { name: 'T' }))
    const [jump] = scrolls.mock.calls.map(([options]) => options)
    expect(jump?.animated).toBe(false)
    await waitFor(() => expect(mockServer.requests).toContain(pageOf(2 * LISTING_PAGE.size)))
    expect(mockServer.requests).not.toContain(pageOf(LISTING_PAGE.size))
    expect(askedFor()).toEqual([])
  })
})
