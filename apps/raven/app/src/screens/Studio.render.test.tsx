import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { DEFAULT_STUDIO_SORT, STUDIOS_COPY } from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { WarmTarget } from '@raven/ui/headless'
import { fireEvent, screen } from '@testing-library/react-native'

import { LIBRARY_PAGES } from '@/libraryPages'
import type * as ServerWarmUp from '@/player/useServerWarmUp'
import {
  APP_ROUTE_PARAMS,
  APP_ROUTES,
  APP_SCREENS,
  ROUTE_TARGETS,
  hrefOf,
  studiosHrefOf,
} from '@/routes'
import { Studio } from '@/screens/Studio'
import { STUDIO_COPY } from '@/screens/copy'
import { useActiveServer } from '@/stores/activeServer'
import { useReduceMotion } from '@/stores/reduceMotion'
import { useStudioSort } from '@/stores/studioSort'
import { FILMS, NAS } from '@/test/homeServer'
import { libraryApi } from '@/test/libraryServer'
import type * as NavigationFocus from '@/test/navigationFocus'
import {
  leaveTestScreen,
  resetTestScreen,
  returnToTestScreen,
  testStack,
} from '@/test/navigationFocus'
import { renderScreen } from '@/test/renderScreen'
import {
  BEACON,
  FILMS_STUDIOS,
  HARBOUR,
  LANTERN,
  NIGHT_FERRY,
  SLOW_HARBOUR,
  STUDIOS,
  TIDEWATER,
} from '@/test/studioServer'

const mockRouter = {
  push: jest.fn<(href: unknown) => void>(),
  back: jest.fn(),
  canGoBack: () => true,
  setParams: jest.fn(),
  dismissTo: jest.fn(),
  dismiss: jest.fn(),
}
const mockParams = jest.fn((): Record<string, string> => ({}))
const mockApi = jest.fn(() =>
  libraryApi({ studios: () => ({ every: STUDIOS, films: FILMS_STUDIOS }) }),
)

// How wide the window stands: a phone, and an iPad upright.
const WIDTHS = { phone: 390, tablet: 834 } as const
const mockWidth = jest.fn<() => number>(() => WIDTHS.tablet)
type HeardWarmUp = { target: WarmTarget | null }
// What the page last asked to have readied.
const mockWarmed: { target: WarmTarget | null } = { target: null }

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth(), height: 1194, scale: 2, fontScale: 1 }),
}))
jest.mock('@/player/useServerWarmUp', () => ({
  ...jest.requireActual<typeof ServerWarmUp>('@/player/useServerWarmUp'),
  useServerWarmUp: ({ target }: HeardWarmUp) => {
    mockWarmed.target = target
  },
}))
jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams(),
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: (_props: ApiForProps) => mockApi(),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

const FROM_LIBRARY = { [APP_ROUTE_PARAMS.library]: String(FILMS.id) }

type RenderStudioProps = { studioKey: string; params?: Record<string, string> }

const renderStudio = async ({ studioKey, params = {} }: RenderStudioProps) => {
  mockParams.mockReturnValue({ [APP_ROUTE_PARAMS.studioKey]: studioKey, ...params })
  return renderScreen({ ui: <Studio /> })
}

describe('Studio on a phone or tablet', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    jest.clearAllMocks()
    resetTestScreen()
    mockWidth.mockReturnValue(WIDTHS.tablet)
    testStack.routes = [
      { name: APP_SCREENS.home },
      { name: APP_SCREENS.studios },
      { name: APP_SCREENS.studio },
    ]
    useStudioSort.setState({ sort: DEFAULT_STUDIO_SORT })
    useReduceMotion.setState({ isReduced: true })
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  it('shows its name, what it holds, and its shows and movies under their headings', async () => {
    await renderStudio({ studioKey: BEACON.key })
    const show = await screen.findByRole('button', { name: new RegExp(`^${TIDEWATER.show.title}`) })

    expect(screen.getByRole('header', { name: BEACON.name })).toBeTruthy()
    expect(screen.getByText('1 show and 2 movies')).toBeTruthy()
    expect(screen.getByRole('header', { name: STUDIOS_COPY.shows })).toBeTruthy()
    expect(screen.getByRole('header', { name: STUDIOS_COPY.movies })).toBeTruthy()
    // Each heading says how many stand under it.
    expect(screen.getByText('1 show')).toBeTruthy()
    expect(screen.getByText('2 movies')).toBeTruthy()

    // The title's page is told the studio, to lead back to it.
    await fireEvent.press(show)
    expect(mockRouter.push).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: APP_ROUTES.item,
        params: expect.objectContaining({ [APP_ROUTE_PARAMS.studio]: BEACON.key }),
      }),
    )
  })

  it('plays one of its titles', async () => {
    await renderStudio({ studioKey: BEACON.key })
    await screen.findByRole('header', { name: STUDIOS_COPY.movies })
    await fireEvent.press(screen.getByRole('button', { name: STUDIOS_COPY.playSomething }))

    // Drawn at random from the two with something left to watch.
    const plays = [SLOW_HARBOUR, NIGHT_FERRY].map(({ id }) =>
      hrefOf({ kind: ROUTE_TARGETS.play, mediaId: id, at: 0 }),
    )
    expect(plays).toContainEqual(mockRouter.push.mock.calls[0]?.[0])
  })

  it('draws another title after each press, readied only once the player has gone', async () => {
    const roll = jest.spyOn(Math, 'random').mockReturnValue(0)
    await renderStudio({ studioKey: BEACON.key })
    await screen.findByRole('header', { name: STUDIOS_COPY.movies })
    const play = () =>
      fireEvent.press(screen.getByRole('button', { name: STUDIOS_COPY.playSomething }))
    const first = mockWarmed.target
    expect(first).not.toBeNull()

    roll.mockReturnValue(0.99)
    await play()
    await leaveTestScreen()
    expect(mockWarmed.target).toBeNull()

    await returnToTestScreen()
    const second = mockWarmed.target
    expect(second).not.toBeNull()
    expect(second?.mediaId).not.toBe(first?.mediaId)
    await play()
    expect(mockRouter.push.mock.calls.map(([href]) => href)).toEqual(
      [first, second].map((drawn) =>
        hrefOf({ kind: ROUTE_TARGETS.play, mediaId: drawn?.mediaId ?? 0, at: 0 }),
      ),
    )
  })

  it("lists other studios at a tablet's foot, the open one marked, each in this one's place", async () => {
    await renderStudio({ studioKey: BEACON.key })
    const other = await screen.findByRole('button', { name: LANTERN.name })
    expect(screen.getByRole('button', { name: BEACON.name, selected: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: LANTERN.name, selected: false })).toBeTruthy()

    await fireEvent.press(other)
    expect(mockRouter.setParams).toHaveBeenCalledWith({
      [APP_ROUTE_PARAMS.studioKey]: LANTERN.key,
    })
    expect(mockRouter.push).not.toHaveBeenCalled()
  })

  it('lists no other studios on a phone', async () => {
    mockWidth.mockReturnValue(WIDTHS.phone)
    await renderStudio({ studioKey: BEACON.key })
    await screen.findByRole('header', { name: STUDIOS_COPY.movies })
    expect(screen.queryByRole('button', { name: LANTERN.name })).toBeNull()
  })

  it("steps to the studios either side in the wall's order, in this one's place", async () => {
    await renderStudio({ studioKey: BEACON.key })
    await fireEvent.press(
      await screen.findByRole('button', { name: STUDIOS_COPY.next(HARBOUR.name) }),
    )
    expect(mockRouter.setParams).toHaveBeenLastCalledWith({
      [APP_ROUTE_PARAMS.studioKey]: HARBOUR.key,
    })
    // The first leads round to the last.
    await fireEvent.press(screen.getByRole('button', { name: STUDIOS_COPY.previous(LANTERN.name) }))
    expect(mockRouter.setParams).toHaveBeenLastCalledWith({
      [APP_ROUTE_PARAMS.studioKey]: LANTERN.key,
    })
    expect(mockRouter.push).not.toHaveBeenCalled()
  })

  it('goes to the wall, or off the studios to what they were opened from', async () => {
    await renderStudio({ studioKey: BEACON.key })
    await fireEvent.press(await screen.findByRole('button', { name: STUDIOS_COPY.allStudios }))
    expect(mockRouter.dismissTo).toHaveBeenCalledWith(studiosHrefOf({ libraryId: null }))

    await fireEvent.press(screen.getByRole('button', { name: STUDIOS_COPY.close }))
    expect(mockRouter.dismiss).toHaveBeenCalledWith(2)
  })

  it('closes to Home when it was opened by a link, with nothing under it', async () => {
    testStack.routes = [{ name: APP_SCREENS.studio }]
    await renderStudio({ studioKey: BEACON.key })
    await fireEvent.press(await screen.findByRole('button', { name: STUDIOS_COPY.close }))
    expect(mockRouter.dismissTo).toHaveBeenCalledWith(APP_ROUTES.home)
  })

  it("shows a library's titles alone when opened from it, and goes back to its pages", async () => {
    await renderStudio({ studioKey: BEACON.key, params: FROM_LIBRARY })
    await screen.findByRole('header', { name: STUDIOS_COPY.movies })
    expect(screen.queryByRole('header', { name: STUDIOS_COPY.shows })).toBeNull()
    // Under its logo and beside the heading alike.
    expect(screen.getAllByText('2 movies')).toHaveLength(2)

    await fireEvent.press(screen.getByRole('button', { name: STUDIOS_COPY.allStudios }))
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ [APP_ROUTE_PARAMS.page]: LIBRARY_PAGES.studios }),
      }),
    )
    await fireEvent.press(screen.getByRole('button', { name: STUDIOS_COPY.close }))
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ [APP_ROUTE_PARAMS.page]: LIBRARY_PAGES.library }),
      }),
    )
  })

  it('says so when the server has no such studio', async () => {
    await renderStudio({ studioKey: 'company-99' })
    expect(await screen.findByText(STUDIO_COPY.missing)).toBeTruthy()
  })
})
