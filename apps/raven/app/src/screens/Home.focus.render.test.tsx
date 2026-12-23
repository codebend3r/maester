import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  DATE_FORMATS,
  type FetchLike,
  HOME_SHELF_TYPES,
  type Hero,
  type Home as HomeAnswer,
  THEME_MODES,
  THEME_TONES,
  isRecord,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import { type AppServer, KEY_ACTIONS, LONG_PRESS_NAMES } from '@raven/native/headless'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import { APP_ROUTES, APP_ROUTE_PARAMS, ROUTE_TARGETS, hrefOf, itemTarget } from '@/routes'
import { Home } from '@/screens/Home'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { useDeviceTone } from '@/stores/deviceTone'
import { useReduceMotion } from '@/stores/reduceMotion'
import { useSideMenu } from '@/stores/sideMenu'
import {
  type AccountData,
  HOME_SERVER_ID,
  MELEYS,
  accountDataOf,
  accountFetchOf,
  signInTestAccount,
} from '@/test/accountData'
import { FILMS, HERO, HOME, NAS, SEVERANCE_PAGE, SPARSE, homeApi } from '@/test/homeServer'
import { heldAnswer } from '@/test/heldAnswer'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { cardButtons } from '@/test/shelfToggles'
import { useLibraryViews } from '@/stores/libraryViews'
import type * as NavigationFocus from '@/test/navigationFocus'
import {
  askedFor,
  focusRequested,
  leaveTestScreen,
  resetTestScreen,
  returnToTestScreen,
} from '@/test/navigationFocus'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'
import type * as RemoteModule from '@/test/tvRemote'
import { holdRemote } from '@/test/tvRemote'

// What Home's read waits on before it is answered, and what it answers when not the server's.
const mockHome: { answer: Promise<void>; home: HomeAnswer | null; hero: Hero | null } = {
  answer: Promise.resolve(),
  home: null,
  hero: null,
}
// Meleys' own library, named as home's Films is, which only its server's name tells apart.
const MELEYS_FILMS = { ...FILMS, id: 5 }

let mockAccount: AccountData = accountDataOf()
const mockAccountFetch: FetchLike = (url, init) => accountFetchOf(mockAccount)(url, init)

const mockApi = jest.fn((server: AppServer) => {
  const api = homeApi(server)
  return {
    ...api,
    listLibraries: async () => (server.id === MELEYS.id ? [MELEYS_FILMS] : api.listLibraries()),
    getHomeInProgress: async () => {
      await mockHome.answer
      return mockHome.home?.inProgress ?? api.getHomeInProgress()
    },
    // A library the answer holds no shelf for has an empty one.
    getHomeRow: async (query: Parameters<typeof api.getHomeRow>[0]) =>
      mockHome.home === null
        ? api.getHomeRow(query)
        : (mockHome.home.shelves.find(({ libraryId }) => libraryId === query.libraryId) ?? {
            libraryId: query.libraryId,
            type: HOME_SHELF_TYPES.media,
            media: [],
          }),
    getHero: async () => mockHome.hero ?? api.getHero(),
  }
})

// The layouts pick their variant once, as they load, so the TV is set before anything does.
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const platform = jest.requireActual<{ default: object }>(
    'react-native/Libraries/Utilities/Platform',
  )
  Object.defineProperty(platform.default, 'isTV', { get: () => true })
  return platform
})
const mockPush = jest.fn()

jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
  useRouter: () => ({ push: mockPush }),
}))
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)
jest.mock('react-native/Libraries/Components/TV/TVEventHandler', () =>
  jest.requireActual<typeof RemoteModule>('@/test/tvRemote').tvEventHandlerMock(),
)
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  openFetch: ((url, init) => mockAccountFetch(url, init)) satisfies FetchLike,
  apiFor: ({ server }: ApiForProps) => mockApi(server),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

const shown = { client: createScreenClient() }

const renderHome = async () => {
  shown.client = createScreenClient()
  return renderScreen({ ui: <Home />, client: shown.client })
}

const BUSBOYS = 'Busboys'
const NIGHT_TRAIN = 'Night Train'

// Waits for the Films shelf's cards, which its shelf reads apart from the rest of Home.
const shelvesRead = () => screen.findByRole('button', { name: NIGHT_TRAIN })

// Home with nothing being watched and an empty Films shelf: every card the shelves held goes.
const WITHOUT_FILMS: HomeAnswer = {
  inProgress: [],
  shelves: HOME.shelves.filter((shelf) => shelf.libraryId !== FILMS.id),
}

type AnswerHomeProps = {
  home: HomeAnswer
  card: string
  isDrawn: boolean
}

/**
 * The server answers Home anew and the shelves are read again, as an event or a refetch does,
 * until the card titled `card` is drawn (`isDrawn`) or gone.
 */
const answerHome = async ({ home, card, isDrawn }: AnswerHomeProps) => {
  mockHome.home = home
  await act(async () => shown.client.invalidateQueries())
  await untilIdle(shown.client)
  await waitFor(() =>
    expect(screen.queryAllByRole('button', { name: card }).length > 0).toBe(isDrawn),
  )
}

// Whatever on screen asks for the remote's focus, by its label.
const preferred = (): unknown[] =>
  [...cardButtons(), ...screen.getAllByRole('link')]
    .filter((node) => node.props.hasTVPreferredFocus === true)
    .map((node) => node.props.accessibilityLabel)

describe('Home on a TV', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    resetTestScreen()
    mockHome.answer = Promise.resolve()
    mockHome.home = null
    mockHome.hero = null
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  it('turns a library shelf to its newest releases from the plate beside its title', async () => {
    useLibraryViews.setState({ choices: {} })
    await renderHome()
    const toggle = await screen.findByRole('button', {
      name: 'Films: Recently added. Show newly released',
    })
    await fireEvent.press(toggle)
    expect(
      await screen.findByRole('button', { name: 'Films: Newly released. Show recently added' }),
    ).toBeTruthy()
    await waitFor(() =>
      expect(cardButtons().map((card) => card.props.accessibilityLabel)).toEqual([
        BUSBOYS,
        NIGHT_TRAIN,
        BUSBOYS,
        'Severance',
      ]),
    )
    useLibraryViews.setState({ choices: {} })
  })

  it('shows the same shelves and cards as the touch layout', async () => {
    await renderHome()
    expect(await screen.findByRole('header', { name: 'Continue watching' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Films' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Series' })).toBeTruthy()
    // Each shelf reads its cards apart from the rest of Home, so they may come after its title.
    await waitFor(() =>
      expect(cardButtons().map((card) => card.props.accessibilityLabel)).toEqual([
        'Busboys',
        'Busboys',
        'Night Train',
        'Severance',
      ]),
    )
  })

  it('draws no way Home on Home, while it loads or once its shelves are drawn', async () => {
    const { answer, release } = heldAnswer()
    mockHome.answer = answer
    await renderHome()
    expect(await screen.findByLabelText('Gathering your libraries')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Home' })).toBeNull()

    release()
    await shelvesRead()
    expect(screen.queryByRole('button', { name: 'Home' })).toBeNull()
  })

  it('puts focus on the first card as it opens, and on no other', async () => {
    await renderHome()
    await shelvesRead()
    const [first, ...rest] = cardButtons()
    if (first === undefined) throw new Error('No card')
    expect(first.props.hasTVPreferredFocus).toBe(true)
    expect(rest.some((card) => card.props.hasTVPreferredFocus === true)).toBe(false)
  })

  it('grows the focused card to its box and rings it, at once when the system asks for less motion', async () => {
    useReduceMotion.setState({ isReduced: true })
    await renderHome()
    await shelvesRead()
    const [first] = cardButtons()
    if (first === undefined) throw new Error('No card')
    const scaleOf = () => {
      const [face] = first.children
      if (typeof face !== 'object' || face === null) throw new Error('No card face')
      return StyleSheet.flatten(face.props.style)?.transform ?? null
    }
    expect(scaleOf()).toEqual([{ scale: 1 / 1.08 }])

    await fireEvent(first, NATIVE_EVENTS.focus)
    expect(scaleOf()).toEqual([{ scale: 1 }])

    await fireEvent(first, NATIVE_EVENTS.blur)
    expect(scaleOf()).toEqual([{ scale: 1 / 1.08 }])
  })

  it("opens a show's marks on a held select of its card, and adds it to Binge", async () => {
    await renderHome()
    const show = await screen.findByRole('button', { name: 'Severance' })
    await fireEvent(show, NATIVE_EVENTS.focus)
    await holdRemote({ key: LONG_PRESS_NAMES.longSelect, eventKeyAction: KEY_ACTIONS.down })

    expect(await screen.findByRole('header', { name: 'Severance' })).toBeTruthy()
    const marks = await screen.findByRole('button', { name: 'Mark watched' })
    expect(marks.props.hasTVPreferredFocus).toBe(true)
    expect(screen.getByRole('button', { name: 'Add to favourites' })).toBeTruthy()
    const binge = screen.getByRole('button', { name: 'Add to binge' })
    // The key coming up names the hold again; the menu, open, hears it as nothing.
    await holdRemote({ key: LONG_PRESS_NAMES.longSelect, eventKeyAction: KEY_ACTIONS.up })
    expect(screen.getAllByRole('header', { name: 'Severance' })).toHaveLength(1)

    await fireEvent.press(binge)
    // The menu closes, and the show joins the Binge section at the top of Home, synopsis and all.
    expect(screen.queryByRole('button', { name: 'Add to binge' })).toBeNull()
    expect(await screen.findByText(SEVERANCE_PAGE.summary ?? '')).toBeTruthy()
    expect(cardButtons()[0]?.props.accessibilityLabel).toBe('Severance')
    await untilIdle(shown.client)
  })

  it('opens no menu on a held select while no card has the focus', async () => {
    await renderHome()
    await screen.findByRole('button', { name: 'Severance' })
    await holdRemote({ key: LONG_PRESS_NAMES.longSelect, eventKeyAction: KEY_ACTIONS.down })
    expect(screen.queryByRole('button', { name: 'Mark watched' })).toBeNull()
  })

  it("lets the remote open a library from its shelf's title", async () => {
    await renderHome()
    await fireEvent.press(await screen.findByRole('link', { name: 'See all in Series' }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.library,
      params: { [APP_ROUTE_PARAMS.id]: '2' },
    })
  })

  it('offers the search in the top row once the shelves are drawn, never before them or first', async () => {
    const { answer, release } = heldAnswer()
    mockHome.answer = answer
    await renderHome()
    expect(await screen.findByLabelText('Gathering your libraries')).toBeTruthy()
    // Drawn alone, it would be all tvOS had to give the opening focus to.
    expect(screen.queryByRole('link', { name: 'Search' })).toBeNull()

    release()
    await shelvesRead()
    const search = screen.getByRole('link', { name: 'Search' })
    expect(search.props.hasTVPreferredFocus).not.toBe(true)
    expect(cardButtons()[0]!.props.hasTVPreferredFocus).toBe(true)

    await fireEvent.press(search)
    expect(mockPush).toHaveBeenCalledWith(APP_ROUTES.search)
  })

  it('offers Settings beside the search with the shelves, and takes the focus back to it on return', async () => {
    const { answer, release } = heldAnswer()
    mockHome.answer = answer
    await renderHome()
    expect(await screen.findByLabelText('Gathering your libraries')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull()

    release()
    await shelvesRead()
    const settings = screen.getByRole('link', { name: 'Settings' })
    expect(preferred()).toEqual(['Busboys'])

    await fireEvent(settings, NATIVE_EVENTS.focus)
    await fireEvent.press(settings)
    expect(mockPush).toHaveBeenCalledWith(APP_ROUTES.settings)
    await leaveTestScreen()
    expect(askedFor()).toEqual([])
    await returnToTestScreen()
    // Once as Home comes to the front, again as the transition that reveals it ends.
    expect(askedFor()).toEqual(['Settings', 'Settings'])
    expect(preferred()).toEqual([])
  })

  it('offers Continue watching in the side menu, and takes the focus back to it on return', async () => {
    await renderHome()
    await shelvesRead()
    const entry = screen.getByRole('link', { name: 'Continue watching' })

    await fireEvent(entry, NATIVE_EVENTS.focus)
    await fireEvent.press(entry)
    expect(mockPush).toHaveBeenCalledWith(APP_ROUTES.continueWatching)
    await leaveTestScreen()
    await returnToTestScreen()
    expect(askedFor()).toEqual(['Continue watching', 'Continue watching'])
  })

  it.each([
    { name: 'Studios', route: APP_ROUTES.studios },
    { name: 'Favourites', route: APP_ROUTES.favourites },
    { name: 'Binge', route: APP_ROUTES.binge },
    { name: 'Requests', route: APP_ROUTES.comingSoon },
  ])(
    'offers $name in the side menu, and takes the focus back to it on return',
    async ({ name, route }) => {
      await renderHome()
      await shelvesRead()
      const entry = screen.getByRole('link', { name })

      await fireEvent(entry, NATIVE_EVENTS.focus)
      await fireEvent.press(entry)
      expect(mockPush).toHaveBeenCalledWith(route)
      await leaveTestScreen()
      await returnToTestScreen()
      expect(askedFor()).toEqual([name, name])
    },
  )

  it('offers every library in the side menu, and takes the focus back to it on return', async () => {
    await renderHome()
    await shelvesRead()
    const entry = screen.getByRole('link', { name: 'Libraries' })

    await fireEvent(entry, NATIVE_EVENTS.focus)
    await fireEvent.press(entry)
    expect(mockPush).toHaveBeenCalledWith(APP_ROUTES.libraries)
    await leaveTestScreen()
    await returnToTestScreen()
    expect(askedFor()).toEqual(['Libraries', 'Libraries'])
  })

  it('puts focus on the first card of the first shelf that has one', async () => {
    useActiveServer.setState({ servers: [SPARSE], activeId: SPARSE.id })
    await renderHome()
    await shelvesRead()
    expect(screen.getByRole('header', { name: 'Cartoons' })).toBeTruthy()
    const [first, ...rest] = cardButtons()
    if (first === undefined) throw new Error('No card')
    expect(first.props.accessibilityLabel).toBe('Busboys')
    expect(first.props.hasTVPreferredFocus).toBe(true)
    expect(rest.some((card) => card.props.hasTVPreferredFocus === true)).toBe(false)
  })

  it('lets the opening focus go once anything on Home has had it, so nothing drawn later takes it', async () => {
    await renderHome()
    await shelvesRead()
    expect(preferred()).toEqual(['Busboys'])

    await fireEvent(screen.getByRole('link', { name: 'Search' }), NATIVE_EVENTS.focus)
    expect(preferred()).toEqual([])

    // The shelves are drawn again: every card goes, then mounts afresh, the first unpreferred.
    await answerHome({ home: WITHOUT_FILMS, card: BUSBOYS, isDrawn: false })
    await answerHome({ home: HOME, card: BUSBOYS, isDrawn: true })
    expect(preferred()).toEqual([])
    expect(askedFor()).toEqual([])
  })

  it('takes the focus back to the card a screen was opened from, on the shelf it sits on', async () => {
    await renderHome()
    await shelvesRead()
    const cards = cardButtons()
    await fireEvent(cards[2]!, NATIVE_EVENTS.focus)
    await fireEvent.press(cards[2]!)
    expect(mockPush).toHaveBeenCalledTimes(1)

    await leaveTestScreen()
    expect(askedFor()).toEqual([])
    await returnToTestScreen()
    // Once as Home comes to the front, again as the transition that reveals it ends.
    expect(askedFor()).toEqual(['Night Train', 'Night Train'])
    expect(preferred()).toEqual([])
  })

  it('takes it back to the copy on its own shelf when a title sits on two', async () => {
    await renderHome()
    await shelvesRead()
    // Busboys is under Continue watching and under Films; the one in Films opens.
    const [, inFilms] = cardButtons()
    await fireEvent.press(inFilms!)
    await leaveTestScreen()
    await returnToTestScreen()
    const [instance, again, ...more] = focusRequested()
    // The same view asks again as the transition ends; compared by identity, not deeply.
    expect(again === instance).toBe(true)
    expect(more.length).toBe(0)
    // The view the card hands over is drawn as the element on screen with its own handlers.
    const [inContinue, inFilmsNow] = cardButtons()
    const focusOf = (view: unknown) =>
      isRecord(view) && isRecord(view.props) ? view.props.onFocus : null
    expect(focusOf(instance) === inFilmsNow!.props.onFocus).toBe(true)
    expect(focusOf(instance) === inContinue!.props.onFocus).toBe(false)
  })

  it('takes it back once, never on a later return from a screen no card opened', async () => {
    await renderHome()
    await shelvesRead()
    await fireEvent.press(cardButtons()[2]!)
    await leaveTestScreen()
    await returnToTestScreen()
    // Once as Home comes to the front, again as the transition that reveals it ends.
    expect(askedFor()).toEqual(['Night Train', 'Night Train'])

    // The viewer moves on, then opens the search, which is not a card, and comes back.
    await fireEvent(cardButtons()[3]!, NATIVE_EVENTS.focus)
    await fireEvent.press(screen.getByRole('link', { name: 'Search' }))
    await leaveTestScreen()
    await returnToTestScreen()
    expect(askedFor()).toEqual(['Night Train', 'Night Train'])
  })

  it('takes the focus back to a card drawn afresh while another screen covered Home', async () => {
    await renderHome()
    await shelvesRead()
    await fireEvent.press(screen.getByRole('button', { name: NIGHT_TRAIN }))
    await leaveTestScreen()

    // Covered, the shelves are read again: the card goes, then comes back as a new view.
    await answerHome({ home: WITHOUT_FILMS, card: NIGHT_TRAIN, isDrawn: false })
    await answerHome({ home: HOME, card: NIGHT_TRAIN, isDrawn: true })

    await returnToTestScreen()
    // Once as Home comes to the front, again as the transition that reveals it ends.
    expect(askedFor()).toEqual([NIGHT_TRAIN, NIGHT_TRAIN])
  })

  it('lets go of an opener no card took, once another screen covers Home again', async () => {
    await renderHome()
    await shelvesRead()
    await fireEvent.press(screen.getByRole('button', { name: NIGHT_TRAIN }))
    await leaveTestScreen()
    await answerHome({ home: WITHOUT_FILMS, card: NIGHT_TRAIN, isDrawn: false })
    await returnToTestScreen()
    expect(askedFor()).toEqual([])

    // The card is drawn again, then the search, which is not a card, opens and goes back.
    await answerHome({ home: HOME, card: NIGHT_TRAIN, isDrawn: true })
    await fireEvent.press(screen.getByRole('link', { name: 'Search' }))
    await leaveTestScreen()
    await returnToTestScreen()
    expect(askedFor()).toEqual([])
  })

  /**
   * Android TV restores no focus as a screen comes back, so with the card gone nothing on Home
   * would have it.
   */
  it('gives Home its opening focus again when the card a screen was opened from has gone', async () => {
    await renderHome()
    await shelvesRead()
    // Busboys under Continue watching opens; while its page covers Home, the spot is cleared.
    await fireEvent(cardButtons()[2]!, NATIVE_EVENTS.focus)
    await fireEvent.press(cardButtons()[0]!)
    await leaveTestScreen()
    mockHome.home = { ...HOME, inProgress: [] }
    await act(async () => shown.client.invalidateQueries())
    await untilIdle(shown.client)
    await waitFor(() =>
      expect(screen.queryByRole('header', { name: 'Continue watching' })).toBeNull(),
    )
    expect(preferred()).toEqual([])

    await returnToTestScreen()
    expect(askedFor()).toEqual([])
    expect(preferred()).toEqual([BUSBOYS])
  })

  // Where a view is laid out down its parent, for the layout events a test fires.
  type LaidOut = { y: number; height: number }

  it('stands a shelf far from the view in as an empty box its height, and draws it again as it comes near', async () => {
    await renderHome()
    const films = await screen.findByTestId(`library:${FILMS.id}`)
    const slot = films.parent
    if (slot === null || slot === undefined) throw new Error('No slot round the Films shelf')
    const [shelves] = screen.container.queryAll(
      (node) => typeof node.props.onScroll === 'function' && node.props.horizontal !== true,
    )
    if (shelves === undefined) throw new Error('No shelves')
    const layout = (box: LaidOut) => ({
      nativeEvent: { layout: { x: 0, width: 1920, ...box } },
    })
    const scrollTo = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y } } })

    await fireEvent(shelves, NATIVE_EVENTS.layout, layout({ y: 0, height: 1000 }))
    await fireEvent(slot, NATIVE_EVENTS.layout, layout({ y: 400, height: 300 }))
    await fireEvent(shelves, NATIVE_EVENTS.scroll, scrollTo(2000))
    expect(screen.queryByTestId(`library:${FILMS.id}`)).toBeNull()
    expect(screen.queryByRole('button', { name: NIGHT_TRAIN })).toBeNull()
    expect(StyleSheet.flatten(slot.props.style)).toEqual({ height: 300 })

    await fireEvent(shelves, NATIVE_EVENTS.scroll, scrollTo(0))
    expect(screen.getByTestId(`library:${FILMS.id}`)).toBeTruthy()
    expect(screen.getByRole('button', { name: NIGHT_TRAIN })).toBeTruthy()
  })
})

describe("Home's hero on a TV", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    resetTestScreen()
    mockHome.answer = Promise.resolve()
    mockHome.home = null
    mockHome.hero = HERO
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    useReduceMotion.setState({ isReduced: true })
  })

  it('draws the first featured title over the shelves, with the focus on its Play', async () => {
    await renderHome()
    expect(await screen.findByText(/^Featured in Films · /)).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Night Train' })).toBeTruthy()
    expect(screen.getByText('A train runs all night.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Show Night Train' })).toBeSelected()
    expect(screen.getByRole('header', { name: 'Films' })).toBeTruthy()
    expect(preferred()).toEqual(['Play Night Train'])
  })

  it('asks for Play again as the transition over a Home drawn afresh ends', async () => {
    await renderHome()
    // tvOS can refuse the ask made mid-transition and give the remote to a piece of the bar.
    const piece = await screen.findByRole('button', { name: 'Show Night Train' })
    await fireEvent(piece, NATIVE_EVENTS.focus)
    expect(askedFor()).toEqual(['Play Night Train'])
    await returnToTestScreen()
    expect(askedFor()).toEqual(['Play Night Train', 'Play Night Train'])
  })

  it('keeps the bar out of reach until Home has had its opening focus', async () => {
    await renderHome()
    const play = await screen.findByRole('button', { name: 'Play Night Train' })
    const reach = (): unknown[] =>
      screen.getAllByRole('button', { name: /^Show / }).map((node) => node.props.focusable)
    expect(reach()).toEqual([false, false])

    await fireEvent(play, NATIVE_EVENTS.focus)
    expect(reach()).toEqual([true, true])
  })

  it('plays the title or opens its page', async () => {
    await renderHome()
    await fireEvent.press(await screen.findByRole('button', { name: 'Play Night Train' }))
    expect(mockPush).toHaveBeenLastCalledWith(
      hrefOf({ kind: ROUTE_TARGETS.play, mediaId: 21, at: 0 }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Details for Night Train' }))
    expect(mockPush).toHaveBeenLastCalledWith(
      hrefOf({ kind: ROUTE_TARGETS.item, itemId: 41, libraryId: FILMS.id, fileId: 21 }),
    )
  })

  it('brings up the title the remote lands on along the bar, and opens its page on a press', async () => {
    await renderHome()
    const piece = await screen.findByRole('button', { name: 'Show Pluribus' })
    await fireEvent(piece, NATIVE_EVENTS.focus)
    expect(await screen.findByText(/^Featured in Series · /)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Show Pluribus' })).toBeSelected()
    expect(screen.queryByRole('button', { name: 'Play Pluribus' })).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Show Pluribus' }))
    expect(mockPush).toHaveBeenLastCalledWith(hrefOf(itemTarget(5)))
    await fireEvent(screen.getByRole('button', { name: 'Show Night Train' }), NATIVE_EVENTS.focus)
    expect(await screen.findByText(/^Featured in Films · /)).toBeTruthy()
  })

  it('draws no bar for a lone title', async () => {
    mockHome.hero = HERO.slice(0, 1)
    await renderHome()
    await screen.findByText(/^Featured in Films · /)
    expect(screen.queryByRole('button', { name: 'Show Night Train' })).toBeNull()
  })

  it('moves on by itself while the remote is elsewhere, and holds while it is on the hero', async () => {
    await renderHome()
    await screen.findByText(/^Featured in Films · /)
    jest.useFakeTimers()
    try {
      // Motion is allowed only now, so the hero's timer runs on the fake clock.
      await act(async () => useReduceMotion.setState({ isReduced: false }))
      await act(async () => jest.advanceTimersByTime(7000))
      expect(screen.getByText(/^Featured in Series · /)).toBeTruthy()
      await fireEvent(
        screen.getByRole('button', { name: 'Details for Pluribus' }),
        NATIVE_EVENTS.focus,
      )
      await act(async () => jest.advanceTimersByTime(14000))
      expect(screen.getByText(/^Featured in Series · /)).toBeTruthy()
    } finally {
      jest.useRealTimers()
    }
  })

  it('stands still when the system asks for less motion', async () => {
    await renderHome()
    await screen.findByText(/^Featured in Films · /)
    jest.useFakeTimers()
    try {
      await act(async () => jest.advanceTimersByTime(14000))
      expect(screen.getByText(/^Featured in Films · /)).toBeTruthy()
    } finally {
      jest.useRealTimers()
    }
  })

  it('leaves the shelves at the top, the first card focused, when there is nothing to feature', async () => {
    mockHome.hero = []
    await renderHome()
    await shelvesRead()
    expect(screen.queryByText(/^Featured in Films · /)).toBeNull()
    expect(preferred()).toEqual(['Busboys'])
  })
})

describe("Home's side menu on a TV, with the account's servers", () => {
  // Folded, the menu is its places alone: the pinned libraries, the theme and the pin come with it open.
  const openMenu = async () => {
    await act(async () => useSideMenu.setState({ isPinned: true }))
  }

  afterEach(async () => {
    await act(async () => useSideMenu.setState({ isPinned: false, hasFocus: false }))
  })

  beforeEach(() => {
    jest.clearAllMocks()
    resetTestScreen()
    useSideMenu.setState({ isPinned: false, hasFocus: false })
    mockHome.answer = Promise.resolve()
    mockHome.home = null
    mockHome.hero = null
    // NAS stands in for home here, as the fake answers its Home.
    useActiveServer.setState({
      home: NAS,
      servers: [NAS, MELEYS],
      activeId: NAS.id,
      homeServerId: HOME_SERVER_ID,
    })
    mockAccount = accountDataOf({
      pins: [
        { serverId: HOME_SERVER_ID, libraryId: FILMS.id, pinnedAt: '1' },
        { serverId: MELEYS.id, libraryId: MELEYS_FILMS.id, pinnedAt: '2' },
      ],
    })
    signInTestAccount()
  })

  it('lists the pins of every server, and opens one on another server by switching to it', async () => {
    await renderHome()
    await shelvesRead()
    expect(screen.queryByRole('link', { name: 'Films' })).toBeNull()
    await openMenu()
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Films' })).toHaveLength(2))
    const [, onMeleys] = screen.getAllByRole('link', { name: 'Films' })
    await fireEvent.press(onMeleys)
    expect(useActiveServer.getState().activeId).toBe(MELEYS.id)
    expect(mockPush).toHaveBeenCalledWith(
      hrefOf({ kind: ROUTE_TARGETS.library, libraryId: MELEYS_FILMS.id, query: '' }),
    )
  })

  it("names each pin's server, unless the account hides them", async () => {
    await openMenu()
    await renderHome()
    await shelvesRead()
    expect(await screen.findByText(MELEYS.name)).toBeTruthy()
    await screen.unmount()
    mockAccount.preferences = { showPinServers: false, dateFormat: DATE_FORMATS.monthFirst }
    await renderHome()
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Films' })).toHaveLength(2))
    await waitFor(() => expect(screen.queryByText(MELEYS.name)).toBeNull())
  })

  it('names the server in use at the head of the menu, and switches from its list', async () => {
    await renderHome()
    await shelvesRead()
    await fireEvent.press(screen.getByRole('link', { name: `Server: ${NAS.name}` }))
    await fireEvent.press(await screen.findByRole('button', { name: MELEYS.name }))
    expect(useActiveServer.getState().activeId).toBe(MELEYS.id)
  })

  it('has no server row while the account keeps one server', async () => {
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    await renderHome()
    await shelvesRead()
    expect(screen.queryByRole('link', { name: `Server: ${NAS.name}` })).toBeNull()
  })

  it('says the name of the foot button the remote is on, and folds the menu away from it', async () => {
    await renderHome()
    await shelvesRead()
    await openMenu()
    const pin = screen.getByRole('link', { name: 'Fold menu away' })
    expect(screen.queryByText('Fold menu away', { includeHiddenElements: true })).toBeNull()
    await fireEvent(pin, NATIVE_EVENTS.focus)
    expect(screen.getByText('Fold menu away', { includeHiddenElements: true })).toBeTruthy()
    await fireEvent.press(pin)
    expect(useSideMenu.getState().isPinned).toBe(false)
    expect(screen.getByText('Keep menu open', { includeHiddenElements: true })).toBeTruthy()
  })

  it("picks the theme for the TV's scheme from the menu while matching the device", async () => {
    useAppPrefs.setState({ themeMode: THEME_MODES.system })
    useDeviceTone.setState({ tone: THEME_TONES.light })
    await renderHome()
    await shelvesRead()
    await openMenu()
    await fireEvent.press(screen.getByRole('link', { name: 'Theme when light: Patina' }))
    await fireEvent.press(await screen.findByRole('button', { name: 'Banana' }))
    expect(useAppPrefs.getState()).toMatchObject({ theme: 'verdigris', lightTheme: 'banana' })
    expect(screen.getByRole('link', { name: 'Theme when light: Banana' })).toBeTruthy()
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    useDeviceTone.setState({ tone: THEME_TONES.dark })
  })
})
