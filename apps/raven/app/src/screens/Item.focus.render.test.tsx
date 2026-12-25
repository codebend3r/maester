import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { APP_CLIENT_CALLS, STUDIOS_COPY } from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { fireEvent, screen, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { pathWithId } from '@raven/native/testing'

import { APP_ROUTES, APP_ROUTE_PARAMS, PLAY_FROM } from '@/routes'
import { Item } from '@/screens/Item'
import { useActiveServer } from '@/stores/activeServer'
import { useReduceMotion } from '@/stores/reduceMotion'
import { CHIP_COLOURS } from '@/theme/appTheme'
import { ITEM_MARKS, ITEM_TEST_IDS, MARK_TEST_IDS } from '@/layouts/itemKit'
import { NAS, SERIES } from '@/test/homeServer'
import {
  BUSBOYS,
  BUSBOYS_FILE,
  GOOD_NEWS_ABOUT_HELL,
  HALF_LOOP,
  SEVERANCE,
  SEVERANCE_ONE,
  itemApi,
} from '@/test/itemServer'
import { BEACON } from '@/test/studioServer'
import { heldAnswer } from '@/test/heldAnswer'
import type * as NavigationFocus from '@/test/navigationFocus'
import {
  askedFor,
  leaveTestScreen,
  resetTestScreen,
  returnToTestScreen,
} from '@/test/navigationFocus'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'
import { NATIVE_EVENTS } from '@/test/nativeEvents'

const mockPush = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id),
}))
// The answers the server's writes and reads wait on, and what lets a held one through, per test.
const mockServer: {
  writes: () => Promise<void>
  reads: (path: string) => Promise<void>
  hasStudio: boolean
  release: () => void
} = {
  writes: async () => undefined,
  reads: async () => undefined,
  hasStudio: false,
  release: () => undefined,
}
const mockApi = jest.fn((_server: AppServer) =>
  itemApi({
    writes: () => mockServer.writes(),
    reads: (path) => mockServer.reads(path),
    hasStudio: () => mockServer.hasStudio,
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
  apiFor: ({ server }: ApiForProps) => mockApi(server),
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
  [...screen.queryAllByRole('button'), ...screen.queryAllByRole('checkbox')]
    .filter((node) => node.props.hasTVPreferredFocus === true)
    .map((node) => node.props.accessibilityLabel)

// A host element on screen, as the queries hand it back.
type ScreenNode = ReturnType<typeof screen.getByRole>

/**
 * The nearest focus guide holding `node` that hands the remote coming into it to a card of its
 * own (`autoFocus`), or null.
 */
const guideAround = (node: ScreenNode | null): ScreenNode | null => {
  if (node === null) return null
  return node.props.autoFocus === true ? node : guideAround(node.parent)
}

// The client this test's screen reads through.
const shown = { client: createScreenClient() }

const renderItem = async (id: number) => {
  mockParams.mockReturnValue({ [APP_ROUTE_PARAMS.id]: String(id) })
  shown.client = createScreenClient()
  return renderScreen({ ui: <Item />, client: shown.client })
}

describe('Item on a TV', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    resetTestScreen()
    mockServer.writes = async () => undefined
    mockServer.reads = async () => undefined
    mockServer.hasStudio = false
    mockServer.release = () => undefined
    useReduceMotion.setState({ isReduced: true })
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  // A write a test held is let through once it is done, and what follows it lands in time.
  afterEach(async () => {
    mockServer.release()
    await untilIdle(shown.client)
  })

  it('offers the studio behind a movie for the remote, by its logo', async () => {
    mockServer.hasStudio = true
    await renderItem(BUSBOYS.id)
    await fireEvent.press(
      await screen.findByRole('link', { name: STUDIOS_COPY.moreFromStudio(BEACON.name) }),
    )
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.studio,
      params: { [APP_ROUTE_PARAMS.studioKey]: BEACON.key },
    })
    const more = await screen.findByRole('header', { name: STUDIOS_COPY.alsoFrom(BEACON.name) })
    // Last on the page, after the cast.
    expect(screen.getByRole('header', { name: 'Cast & Crew' })).toBeTruthy()
    expect(screen.getAllByRole('header').at(-1)).toBe(more)
  })

  it('opens with the focus on Resume, and only on Resume', async () => {
    await renderItem(BUSBOYS.id)
    await screen.findByRole('button', { name: 'Resume from 50:00' })
    expect(preferred()).toEqual(['Resume from 50:00'])
    expect(screen.getByTestId(ITEM_TEST_IDS.timeLeft).props.children).toBe('50m left')
  })

  it('says how far through a film in progress is in its Watched mark, with a way to start over', async () => {
    await renderItem(BUSBOYS.id)
    await screen.findByRole('button', { name: 'Resume from 50:00' })
    expect(screen.getByRole('button', { name: 'Play from the beginning' })).toBeTruthy()
    const watched = screen.getByTestId(MARK_TEST_IDS[ITEM_MARKS.watched])
    expect(within(watched).getByText('50%', { includeHiddenElements: true })).toBeTruthy()
  })

  it('asks for the focus once: not again once the viewer has moved it, nor as Play changes', async () => {
    // The mark is held unanswered, so the page shows it as made rather than read again.
    const write = heldAnswer()
    mockServer.writes = () => write.answer
    mockServer.release = write.release
    await renderItem(BUSBOYS.id)
    const watched = await screen.findByRole('checkbox', { name: 'Mark watched' })

    await fireEvent(watched, NATIVE_EVENTS.focus)
    expect(preferred()).toEqual([])

    await fireEvent.press(watched)
    // Marking clears the resume spot, so the button that held the focus now reads Play.
    await screen.findByRole('button', { name: 'Play' })
    expect(preferred()).toEqual([])
  })

  it("puts a show's seasons on a row the remote moves along, Play first", async () => {
    await renderItem(SEVERANCE.id)
    await screen.findByRole('button', { name: 'Play S01E01' })
    expect(preferred()).toEqual(['Play S01E01'])

    const season = screen.getByRole('button', { name: 'Season 1' })
    await fireEvent(season, NATIVE_EVENTS.focus)
    await fireEvent.press(season)
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.item,
      params: {
        [APP_ROUTE_PARAMS.id]: String(SEVERANCE_ONE.id),
        [APP_ROUTE_PARAMS.library]: String(SERIES.id),
      },
    })
  })

  it("waits for a show's next episode before drawing anything the remote could take first", async () => {
    const next = heldAnswer()
    const nextPath = pathWithId({ path: APP_CLIENT_CALLS.nextEpisode.path, id: SEVERANCE.id })
    mockServer.reads = (path) => (path === nextPath ? next.answer : Promise.resolve())
    await renderItem(SEVERANCE.id)
    await screen.findByRole('header', { name: 'Severance' })

    // Nothing focusable is drawn yet, so tvOS has nothing else to give the focus to.
    const seasonEarly = screen.queryByRole('button', { name: 'Season 1' })
    const homeEarly = screen.queryByRole('button', { name: 'Home' })
    next.release()
    expect(seasonEarly).toBeNull()
    expect(homeEarly).toBeNull()

    await screen.findByRole('button', { name: 'Play S01E01' })
    expect(preferred()).toEqual(['Play S01E01'])
    expect(screen.getByRole('button', { name: 'Season 1' })).toBeTruthy()
  })

  it('puts the way Home in a band of its own above the actions, which Up from Play reaches', async () => {
    await renderItem(SEVERANCE.id)
    const play = await screen.findByRole('button', { name: 'Play S01E01' })
    const home = screen.getByRole('button', { name: 'Home' })
    expect(screen.getAllByRole('button')[0]).toBe(home)
    const homeBand = guideAround(home)
    const actions = guideAround(play)
    if (homeBand === null || actions === null) throw new Error('No focus guide')
    expect(homeBand).not.toBe(actions)
    expect(within(homeBand).queryByRole('button', { name: 'Play S01E01' })).toBeNull()

    await fireEvent(home, NATIVE_EVENTS.focus)
    expect(preferred()).toEqual(['Play S01E01'])
  })

  it('marks a show as binging from the status panel, saying On once it is', async () => {
    await renderItem(SEVERANCE.id)
    await screen.findByRole('button', { name: 'Play S01E01' })
    const binge = screen.getByRole('checkbox', { name: 'Mark as binging', checked: false })
    expect(within(binge).getByText('Off', { includeHiddenElements: true })).toBeTruthy()

    await fireEvent(binge, NATIVE_EVENTS.focus)
    await fireEvent.press(binge)

    const binging = await screen.findByRole('checkbox', { name: 'Binging', checked: true })
    expect(within(binging).getByText('On', { includeHiddenElements: true })).toBeTruthy()
  })

  it("puts a season's episodes on a row, each opening its page", async () => {
    await renderItem(SEVERANCE_ONE.id)
    expect(await screen.findByRole('button', { name: 'E2 · Half Loop' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'E1 · Good News About Hell' })).toBeTruthy()
    expect(preferred()).toEqual(['Play S01E01'])
  })

  it('offers to mark the whole season watched from the status panel, saying how much is', async () => {
    // The mark is held unanswered, so the page shows it as made rather than read again.
    const write = heldAnswer()
    mockServer.writes = () => write.answer
    mockServer.release = write.release
    await renderItem(SEVERANCE_ONE.id)
    const watched = await screen.findByRole('checkbox', { name: 'Mark season watched' })
    expect(within(watched).getByText('None', { includeHiddenElements: true })).toBeTruthy()
    expect(within(watched).getByText('Watched', { includeHiddenElements: true })).toBeTruthy()

    await fireEvent.press(watched)
    const marked = await screen.findByRole('checkbox', { name: 'Season watched', checked: true })
    expect(within(marked).getByText('All', { includeHiddenElements: true })).toBeTruthy()
  })

  it('keeps the marks in a band of their own over Play, so Up from Play lands on one', async () => {
    await renderItem(SEVERANCE.id)
    const play = await screen.findByRole('button', { name: 'Play S01E01' })
    const rating = screen.getByTestId(ITEM_TEST_IDS.rating)
    const marks = guideAround(rating)
    expect(marks).not.toBeNull()
    expect(marks).not.toBe(guideAround(play))
    expect(
      within(marks ?? rating).getByRole('checkbox', { name: 'Mark show watched' }),
    ).toBeTruthy()
    expect(within(marks ?? rating).queryByRole('button', { name: 'Play S01E01' })).toBeNull()
    expect(preferred()).toEqual(['Play S01E01'])
  })

  it('opens the rating sheet from Your rating, and saves the mark it is left on', async () => {
    await renderItem(SEVERANCE.id)
    await fireEvent.press(await screen.findByRole('button', { name: 'Your rating: No rating' }))
    expect(screen.getByText('/100')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Remove rating' })).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Save rating' }))
    expect(await screen.findByRole('button', { name: 'Your rating: 50 out of 100' })).toBeTruthy()
    expect(screen.queryByText('/100')).toBeNull()
  })

  it("brings the remote down from a show's actions to its seasons, and up again", async () => {
    await renderItem(SEVERANCE.id)
    const play = await screen.findByRole('button', { name: 'Play S01E01' })
    /**
     * Each is a guide the width of the page: Play sits to the right of the poster, past the
     * seasons' first card, so without them Down skipped the row for whatever lay under Play.
     */
    const seasons = guideAround(screen.getByRole('button', { name: 'Season 1' }))
    const actions = guideAround(play)
    if (seasons === null || actions === null) throw new Error('No focus guide')
    expect(within(seasons).queryByRole('button', { name: 'Play S01E01' })).toBeNull()
    expect(within(actions).queryByRole('button', { name: 'Season 1' })).toBeNull()
    expect(within(actions).getByRole('checkbox', { name: 'Mark show watched' })).toBeTruthy()
  })

  it('takes the focus back to the season a page was opened from', async () => {
    await renderItem(SEVERANCE.id)
    const season = await screen.findByRole('button', { name: 'Season 1' })
    await fireEvent(season, NATIVE_EVENTS.focus)
    await fireEvent.press(season)
    await leaveTestScreen()
    expect(askedFor()).toEqual([])
    await returnToTestScreen()
    // Once as the screen comes to the front, again as the transition that reveals it ends.
    expect(askedFor()).toEqual(['Season 1', 'Season 1'])
    expect(preferred()).toEqual([])
  })

  it('gives an episode its next, and the way up to its show and its season', async () => {
    await renderItem(GOOD_NEWS_ABOUT_HELL.id)
    await screen.findByRole('button', { name: 'Play' })

    await fireEvent.press(await screen.findByRole('button', { name: 'Next S01E02' }))
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: APP_ROUTES.play,
      params: { [APP_ROUTE_PARAMS.mediaId]: String(HALF_LOOP.primary?.id ?? '') },
    })

    await fireEvent.press(screen.getByRole('link', { name: 'Go to Severance' }))
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: APP_ROUTES.item,
      params: { [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id) },
    })

    await fireEvent.press(await screen.findByRole('link', { name: 'Go to Season 1' }))
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: APP_ROUTES.item,
      params: { [APP_ROUTE_PARAMS.id]: String(SEVERANCE_ONE.id) },
    })
    expect(preferred()).toEqual(['Play'])
  })

  it("chips the file's resolution and codec in the web's colours", async () => {
    await renderItem(BUSBOYS.id)
    const resolution = await screen.findByLabelText('Video resolution: 1080p')
    expect(StyleSheet.flatten(resolution.props.style).backgroundColor).toBe(CHIP_COLOURS.p1080)
    const codec = screen.getByLabelText('Video codec: HEVC')
    expect(StyleSheet.flatten(codec.props.style).backgroundColor).toBe(CHIP_COLOURS.hevc)
  })

  it('asks a film for no next and gives it no way up, only the way to its saga', async () => {
    await renderItem(BUSBOYS.id)
    await screen.findByRole('button', { name: 'Resume from 50:00' })
    expect(screen.queryByRole('link', { name: /^Go to/u })).toBeNull()
    expect(await screen.findByRole('link', { name: 'View saga Busboys Collection' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Next/u })).toBeNull()
  })

  it('offers Play from the beginning beside Resume, which opens the player at the very start', async () => {
    await renderItem(BUSBOYS.id)
    await screen.findByRole('button', { name: 'Resume from 50:00' })
    await fireEvent.press(screen.getByRole('button', { name: 'Play from the beginning' }))
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: APP_ROUTES.play,
      params: {
        [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_FILE.id),
        [APP_ROUTE_PARAMS.from]: PLAY_FROM.start,
      },
    })
    expect(preferred()).toEqual(['Resume from 50:00'])
  })

  it('offers no Play from the beginning for a video not started', async () => {
    await renderItem(GOOD_NEWS_ABOUT_HELL.id)
    await screen.findByRole('button', { name: 'Play' })
    expect(screen.queryByRole('button', { name: 'Play from the beginning' })).toBeNull()
  })
})
