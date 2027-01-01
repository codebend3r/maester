import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  HTTP_METHODS,
  APP_CLIENT_CALLS,
  DIRECTORS_COPY,
  SESSION_KINDS,
  SESSION_PARAMS,
  STUDIOS_COPY,
  WATCH_TARGET_KINDS,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { fireEvent, screen, within } from '@testing-library/react-native'
import { ActionSheetIOS, StyleSheet } from 'react-native'
import { type HeardRequest, pathWithId } from '@raven/native/testing'

import { ITEM_TEST_IDS } from '@/layouts/itemKit'
import { CHIP_COLOURS } from '@/theme/appTheme'
import { APP_ROUTES, APP_ROUTE_PARAMS, PLAY_FROM } from '@/routes'
import { Item } from '@/screens/Item'
import { useActiveServer } from '@/stores/activeServer'
import { NAS, SERIES } from '@/test/homeServer'
import {
  BUSBOYS,
  BUSBOYS_FILE,
  BUSBOYS_SAGA,
  GOOD_NEWS_ABOUT_HELL,
  SEVERANCE,
  SEVERANCE_ONE,
  itemApi,
} from '@/test/itemServer'
import { BEACON, SLOW_HARBOUR } from '@/test/studioServer'
import { heldAnswer } from '@/test/heldAnswer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

const mockPush = jest.fn()
const mockBack = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id),
}))
// What the server heard, and the answers its writes and reads wait on, per test.
const mockServer: {
  heard: HeardRequest[]
  writes: () => Promise<void>
  reads: (path: string) => Promise<void>
  hasStudio: boolean
  binge: readonly number[]
} = {
  heard: [],
  writes: async () => undefined,
  reads: async () => undefined,
  hasStudio: false,
  binge: [],
}
const mockApi = jest.fn((_server: AppServer) =>
  itemApi({
    hear: (request) => {
      mockServer.heard = [...mockServer.heard, request]
    },
    writes: () => mockServer.writes(),
    reads: (path) => mockServer.reads(path),
    hasStudio: () => mockServer.hasStudio,
    binge: {
      read: () => mockServer.binge,
      write: (ids) => {
        mockServer.binge = ids
      },
    },
  }),
)

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush, back: mockBack, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams(),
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

const { setWatched, setItemFavourite, setItemRating, setBinge } = APP_CLIENT_CALLS

// The client this test's screen reads through.
const shown = { client: createScreenClient() }

const renderItem = async (params: Record<string, string>) => {
  mockParams.mockReturnValue(params)
  shown.client = createScreenClient()
  return renderScreen({ ui: <Item />, client: shown.client })
}

// The writes the server heard, without its reads.
const writes = (): HeardRequest[] =>
  mockServer.heard.filter(({ method }) => method !== HTTP_METHODS.get)

describe('Item on a phone or tablet', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockServer.heard = []
    mockServer.writes = async () => undefined
    mockServer.reads = async () => undefined
    mockServer.hasStudio = false
    mockServer.binge = []
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  // What the page still reads, such as a season's show, lands before the test ends.
  afterEach(() => untilIdle(shown.client))

  it("leads to the studio behind a movie, and shows more of that studio's titles", async () => {
    mockServer.hasStudio = true
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) })

    const more = await screen.findByRole('header', { name: STUDIOS_COPY.alsoFrom(BEACON.name) })
    // Last on the page, after the cast.
    expect(screen.getByRole('header', { name: 'Cast & Crew' })).toBeTruthy()
    expect(screen.getAllByRole('header').at(-1)).toBe(more)
    expect(
      screen.getByRole('button', { name: new RegExp(`^${SLOW_HARBOUR.item?.title}`) }),
    ).toBeTruthy()
    await fireEvent.press(
      screen.getByRole('link', { name: STUDIOS_COPY.moreFromStudio(BEACON.name) }),
    )
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.studio,
      params: { [APP_ROUTE_PARAMS.studioKey]: BEACON.key },
    })
  })

  it("leads back to the studio's page it was opened from", async () => {
    mockServer.hasStudio = true
    await renderItem({
      [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id),
      [APP_ROUTE_PARAMS.studio]: BEACON.key,
    })
    await fireEvent.press(
      await screen.findByRole('link', { name: STUDIOS_COPY.backToStudio(BEACON.name) }),
    )
    expect(mockBack).toHaveBeenCalled()
    expect(
      screen.queryByRole('link', { name: STUDIOS_COPY.moreFromStudio(BEACON.name) }),
    ).toBeNull()
  })

  it('names no studio for a movie with none known', async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) })
    await screen.findByRole('header', { name: 'Busboys' })
    expect(screen.queryByText(STUDIOS_COPY.moreFrom)).toBeNull()
  })

  it('shows a half-watched movie with Resume and the time left', async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) })

    expect(await screen.findByRole('header', { name: 'Busboys' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Resume from 50:00' })).toBeTruthy()
    expect(screen.getByTestId(ITEM_TEST_IDS.timeLeft).props.children).toBe('50m left')
    const underWay = screen.getByRole('checkbox', { name: 'Mark watched', checked: 'mixed' })
    expect(underWay.props.accessibilityValue).toEqual({ text: '50%' })
    expect(
      screen.getByTestId(ITEM_TEST_IDS.pictureProgress, { includeHiddenElements: true }),
    ).toBeTruthy()
    expect(
      screen.queryByTestId(ITEM_TEST_IDS.pictureCheck, { includeHiddenElements: true }),
    ).toBeNull()
    expect(
      within(screen.getByTestId(ITEM_TEST_IDS.rating)).getByText('Rate', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: DIRECTORS_COPY.person('Mark Kimball') })).toBeTruthy()
    expect(
      screen.getByText('Two busboys at a downtown steakhouse plan one last perfect shift.'),
    ).toBeTruthy()
    expect(screen.getByText('Rudy / Director')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull()
  })

  it('draws the backdrop behind the whole page, not as a banner above the poster', async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) })
    await screen.findByRole('header', { name: 'Busboys' })

    const picture = screen.getByTestId(ITEM_TEST_IDS.backdrop, { includeHiddenElements: true })
    const backdrop = StyleSheet.flatten(picture.props.style)
    expect(backdrop.position).toBe('absolute')
    expect(backdrop.opacity).toBeLessThan(1)
    // Its box is pinned to the top and fades into the ground, so the page below is the theme's colour.
    const box = StyleSheet.flatten(picture.parent?.props.style)
    expect(box.position).toBe('absolute')
    expect(box.top).toBe(0)
  })

  it('lets the backdrop show faintly through the synopsis plate', async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) })
    const summary = await screen.findByText(
      'Two busboys at a downtown steakhouse plan one last perfect shift.',
    )
    const plate = StyleSheet.flatten(summary.parent?.props.style)
    expect(plate.backgroundColor).toMatch(/^#[\da-f]{6}[\da-f]{2}$/i)
  })

  it("chips the file's resolution and codec in the web's colours, with the dark ink", async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) })
    const resolution = await screen.findByLabelText('Video resolution: 1080p')
    expect(StyleSheet.flatten(resolution.props.style).backgroundColor).toBe(CHIP_COLOURS.p1080)
    const codec = screen.getByLabelText('Video codec: HEVC')
    expect(StyleSheet.flatten(codec.props.style).backgroundColor).toBe(CHIP_COLOURS.hevc)
    expect(StyleSheet.flatten(screen.getByText('HEVC').props.style).color).toBe(CHIP_COLOURS.ink)
  })

  it('plays the file Play starts', async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) })
    await fireEvent.press(await screen.findByRole('button', { name: 'Resume from 50:00' }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.play,
      params: {
        [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_FILE.id),
        [APP_ROUTE_PARAMS.at]: String(BUSBOYS_FILE.position),
      },
    })
  })

  it('marks the movie watched, flipping the button before the server answers', async () => {
    const { answer, release } = heldAnswer()
    mockServer.writes = () => answer
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) })

    await fireEvent.press(
      await screen.findByRole('checkbox', { name: 'Mark watched', checked: 'mixed' }),
    )

    const watched = await screen.findByRole('checkbox', { name: 'Watched', checked: true })
    expect(within(watched).getByText('Yes', { includeHiddenElements: true })).toBeTruthy()
    // Marking clears the resume spot, so Play starts from the top again.
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    expect(
      screen.getByTestId(ITEM_TEST_IDS.pictureCheck, { includeHiddenElements: true }),
    ).toBeTruthy()
    expect(
      screen.queryByTestId(ITEM_TEST_IDS.pictureProgress, { includeHiddenElements: true }),
    ).toBeNull()
    expect(screen.queryByTestId(ITEM_TEST_IDS.timeLeft)).toBeNull()
    expect(writes()).toEqual([
      {
        method: HTTP_METHODS.put,
        path: setWatched.path,
        body: { watched: true, targets: [{ kind: WATCH_TARGET_KINDS.media, id: BUSBOYS_FILE.id }] },
      },
    ])
    release()
  })

  it("lists a show's seasons, each opening its page, and plays the next episode", async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id) })

    expect(await screen.findByRole('header', { name: 'Severance' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Seasons' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Play S01E01' })).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: 'Season 2' }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.item,
      params: { [APP_ROUTE_PARAMS.id]: '7', [APP_ROUTE_PARAMS.library]: String(SERIES.id) },
    })
  })

  it("offers a show's marks while its next episode is read, and Play once it is, as the web does", async () => {
    const next = heldAnswer()
    const nextPath = pathWithId({ path: APP_CLIENT_CALLS.nextEpisode.path, id: SEVERANCE.id })
    mockServer.reads = (path) => (path === nextPath ? next.answer : Promise.resolve())
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id) })

    expect(await screen.findByRole('checkbox', { name: 'Favourite', checked: false })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Mark show watched' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Play S01E01' })).toBeNull()

    next.release()
    expect(await screen.findByRole('button', { name: 'Play S01E01' })).toBeTruthy()
  })

  it('marks a show a favourite, showing it before the server answers', async () => {
    const { answer, release } = heldAnswer()
    mockServer.writes = () => answer
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id) })

    await fireEvent.press(
      await screen.findByRole('checkbox', { name: 'Favourite', checked: false }),
    )

    expect(await screen.findByRole('checkbox', { name: 'Favourite', checked: true })).toBeTruthy()
    expect(writes()).toEqual([
      {
        method: HTTP_METHODS.put,
        path: pathWithId({ path: setItemFavourite.path, id: SEVERANCE.id }),
        body: { favourite: true },
      },
    ])
    release()
  })

  it('rates a show from 0 to 100 through the picker, and says the mark once the server answers', async () => {
    jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation((options, done) => done(options.options.indexOf('85 out of 100')))
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id) })

    await fireEvent.press(await screen.findByRole('button', { name: 'Your rating: No rating' }))

    expect(await screen.findByRole('button', { name: 'Your rating: 85 out of 100' })).toBeTruthy()
    expect(writes()).toEqual([
      {
        method: HTTP_METHODS.put,
        path: pathWithId({ path: setItemRating.path, id: SEVERANCE.id }),
        body: { rating: 85 },
      },
    ])
  })

  it('marks a show as binging and takes it off again, as the server answers', async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id) })

    await fireEvent.press(
      await screen.findByRole('checkbox', { name: 'Mark as binging', checked: false }),
    )
    await fireEvent.press(await screen.findByRole('checkbox', { name: 'Binging', checked: true }))

    expect(
      await screen.findByRole('checkbox', { name: 'Mark as binging', checked: false }),
    ).toBeTruthy()
    const bingePath = pathWithId({ path: setBinge.path, id: SEVERANCE.id })
    expect(writes()).toEqual([
      { method: HTTP_METHODS.put, path: bingePath, body: { binge: true } },
      { method: HTTP_METHODS.put, path: bingePath, body: { binge: false } },
    ])
  })

  it('says why a show cannot join a full binge list, and asks nothing when pressed', async () => {
    mockServer.binge = [1, 2, 3, 5]
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id) })

    const binge = await screen.findByRole('checkbox', {
      name: 'Mark as binging. You can binge up to four shows. Remove a show to make room for another.',
      disabled: true,
    })
    await fireEvent.press(binge)

    expect(writes()).toEqual([])
  })

  it('offers no Binge on a season', async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE_ONE.id) })
    await screen.findByRole('checkbox', { name: 'Mark season watched' })
    expect(screen.queryByRole('checkbox', { name: 'Mark as binging' })).toBeNull()
  })

  it("lists a season's episodes, each opening its page in its library", async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE_ONE.id) })

    expect(await screen.findByRole('header', { name: 'Season 1' })).toBeTruthy()
    expect(screen.getByText('Severance')).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Episodes' })).toBeTruthy()
    // Each row is read out with its line, and whether it is watched.
    expect(screen.getByRole('button', { name: /^E2 · Half Loop, .+ · 55m$/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Play S01E01' })).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: /^E1 · Good News About Hell, / }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.item,
      params: {
        [APP_ROUTE_PARAMS.id]: String(GOOD_NEWS_ABOUT_HELL.id),
        [APP_ROUTE_PARAMS.library]: String(SERIES.id),
      },
    })
  })

  it("links a movie to its saga, as the web's saga card does", async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) })

    await fireEvent.press(await screen.findByRole('link', { name: 'View saga Busboys Collection' }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.saga,
      params: {
        [APP_ROUTE_PARAMS.id]: BUSBOYS_SAGA.tmdbId,
        [APP_ROUTE_PARAMS.library]: String(BUSBOYS_FILE.libraryId),
      },
    })
  })

  it("plays a show all from its first episode, on through the show's session", async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id) })

    await fireEvent.press(await screen.findByRole('button', { name: 'Play all' }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.play,
      params: {
        [APP_ROUTE_PARAMS.mediaId]: '12',
        [APP_ROUTE_PARAMS.from]: PLAY_FROM.start,
        [SESSION_PARAMS.session]: SESSION_KINDS.show,
      },
    })
  })

  it("shuffles a season's whole show, each next drawn by the server", async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE_ONE.id) })

    await fireEvent.press(await screen.findByRole('button', { name: 'Shuffle' }))
    await untilIdle(shown.client)
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.play,
      params: {
        [APP_ROUTE_PARAMS.mediaId]: '12',
        [SESSION_PARAMS.session]: SESSION_KINDS.shuffle,
        [SESSION_PARAMS.scope]: String(SEVERANCE.id),
      },
    })
  })

  it('names an episode by its show, season and number', async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(GOOD_NEWS_ABOUT_HELL.id) })

    expect(await screen.findByRole('header', { name: 'Good News About Hell' })).toBeTruthy()
    expect(screen.getByText('Severance · S01 · E01')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it("goes back to the show in the episode's library from the show's name over an episode, and from a season's", async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(GOOD_NEWS_ABOUT_HELL.id) })

    await fireEvent.press(await screen.findByRole('link', { name: 'Back to Severance' }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.item,
      params: {
        [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id),
        [APP_ROUTE_PARAMS.library]: String(SERIES.id),
      },
    })
  })

  it("offers no way home on a show's own page", async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id) })

    expect(await screen.findByRole('header', { name: 'Severance' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Back to Severance' })).toBeNull()
  })

  it('says a title is not there for an address that names none, and asks nothing', async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: '1e3' })

    expect(await screen.findByText('This title is not on the server.')).toBeTruthy()
    expect(mockServer.heard.map(({ path }) => path)).not.toContain(
      pathWithId({ path: APP_CLIENT_CALLS.getItem.path, id: 1000 }),
    )
  })

  it('says a title the server does not have is not there', async () => {
    await renderItem({ [APP_ROUTE_PARAMS.id]: '999' })
    expect(await screen.findByText('This title is not on the server.')).toBeTruthy()
  })
})
