import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { DEFAULT_STUDIO_SORT, STUDIOS_COPY } from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import { fireEvent, screen } from '@testing-library/react-native'

import { APP_ROUTE_PARAMS, APP_ROUTES, studiosHrefOf } from '@/routes'
import { Studio } from '@/screens/Studio'
import { Studios } from '@/screens/Studios'
import { useActiveServer } from '@/stores/activeServer'
import { useStudioSort } from '@/stores/studioSort'
import { NAS } from '@/test/homeServer'
import { libraryApi } from '@/test/libraryServer'
import type * as NavigationFocus from '@/test/navigationFocus'
import { askedFor, resetTestScreen } from '@/test/navigationFocus'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { renderScreen } from '@/test/renderScreen'
import { BEACON, HARBOUR, LANTERN, STUDIOS, TIDEWATER } from '@/test/studioServer'

const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  canGoBack: () => true,
  setParams: jest.fn(),
  dismissTo: jest.fn(),
}
const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.studioKey]: BEACON.key,
}))
const mockApi = jest.fn(() => libraryApi({ studios: () => ({ every: STUDIOS, films: [] }) }))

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
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams(),
}))
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)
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

// The TV's grid waits for the height left under the header, which jest never lays out.
const layOut = async () => {
  await screen.findByRole('header', { name: STUDIOS_COPY.title })
  const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 1920, height: 800 } } }
  // One at a time: each event is an act() of its own, and they may not overlap.
  await screen.container
    .queryAll((node) => typeof node.props.onLayout === 'function')
    .reduce<Promise<void>>(async (before, node) => {
      await before
      await fireEvent(node, NATIVE_EVENTS.layout, layout)
    }, Promise.resolve())
}

// The buttons that ask for the remote's focus as they open.
const preferred = (): string[] =>
  screen
    .getAllByRole('button')
    .filter(({ props }) => props.hasTVPreferredFocus === true)
    .map(({ props }) => props.accessibilityLabel)

const beaconTile = { name: `${BEACON.name}, 1 show and 2 movies` } as const

describe('the studios on a TV', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    resetTestScreen()
    useStudioSort.setState({ sort: DEFAULT_STUDIO_SORT })
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  it('stand as tiles the remote opens on, with the search and the sort over them', async () => {
    await renderScreen({ ui: <Studios /> })
    await layOut()
    const tile = await screen.findByRole('button', beaconTile)

    expect(preferred()).toEqual([beaconTile.name])
    expect(screen.getByLabelText(STUDIOS_COPY.search)).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Sort: .*, Most first$/u })).toBeTruthy()
    await fireEvent.press(tile)
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: APP_ROUTES.studio,
      params: { [APP_ROUTE_PARAMS.studioKey]: BEACON.key },
    })
  })

  it('open one on Play something, with its titles below and the next studio beside', async () => {
    await renderScreen({ ui: <Studio /> })
    expect(
      await screen.findByRole('button', { name: new RegExp(`^${TIDEWATER.show.title}`) }),
    ).toBeTruthy()

    expect(screen.getByRole('header', { name: BEACON.name })).toBeTruthy()
    expect(preferred()).toEqual([STUDIOS_COPY.playSomething])
    await fireEvent.press(screen.getByRole('button', { name: STUDIOS_COPY.next(HARBOUR.name) }))
    expect(mockRouter.setParams).toHaveBeenCalledWith({
      [APP_ROUTE_PARAMS.studioKey]: HARBOUR.key,
    })
    await fireEvent.press(screen.getByRole('button', { name: STUDIOS_COPY.allStudios }))
    expect(mockRouter.dismissTo).toHaveBeenCalledWith(studiosHrefOf({ libraryId: null }))
  })

  it('list the others at the foot of one, each shown in its place from the top', async () => {
    await renderScreen({ ui: <Studio /> })
    const other = await screen.findByRole('button', { name: LANTERN.name })
    expect(screen.getByRole('button', { name: BEACON.name, selected: true })).toBeTruthy()

    await fireEvent.press(other)
    expect(mockRouter.setParams).toHaveBeenCalledWith({
      [APP_ROUTE_PARAMS.studioKey]: LANTERN.key,
    })
    // The remote goes back up to Play something with the page.
    expect(askedFor().at(-1)).toBe(STUDIOS_COPY.playSomething)
  })
})
