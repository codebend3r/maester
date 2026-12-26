import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { DEFAULT_STUDIO_SORT, STUDIOS_COPY, STUDIO_SORT_FIELDS, type Studio } from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import { fireEvent, screen, within } from '@testing-library/react-native'
import { ActionSheetIOS } from 'react-native'

import { APP_ROUTE_PARAMS, APP_ROUTES } from '@/routes'
import { Studios } from '@/screens/Studios'
import { useActiveServer } from '@/stores/activeServer'
import { useStudioSort } from '@/stores/studioSort'
import { NAS } from '@/test/homeServer'
import { libraryApi } from '@/test/libraryServer'
import { renderScreen } from '@/test/renderScreen'
import { BEACON, HARBOUR, LANTERN, STUDIOS } from '@/test/studioServer'

const mockPush = jest.fn()
// How wide the window stands: a phone, and an iPad upright, whose tools and search stand open along the top.
const WIDTHS = { phone: 390, tablet: 834 } as const
const mockWidth = jest.fn<() => number>(() => WIDTHS.tablet)
const mockServer: { studios: Studio[] } = { studios: [] }
const mockApi = jest.fn(() =>
  libraryApi({ studios: () => ({ every: mockServer.studios, films: [] }) }),
)

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth(), height: 844, scale: 2, fontScale: 1 }),
}))
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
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

const TILES = {
  beacon: `${BEACON.name}, 1 show and 2 movies`,
  harbour: `${HARBOUR.name}, 2 movies`,
  lantern: `${LANTERN.name}, 1 movie`,
} as const

// The tiles on screen, in the order they stand.
const tiles = (): string[] =>
  screen
    .getAllByRole('button')
    .map(({ props }) => String(props.accessibilityLabel))
    .filter((label) => Object.values(TILES).some((tile) => tile === label))

describe('Studios on a phone or tablet', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockServer.studios = STUDIOS
    mockWidth.mockReturnValue(WIDTHS.tablet)
    useStudioSort.setState({ sort: DEFAULT_STUDIO_SORT })
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  it('draws a tile for each studio, the most titles first, by its logo or its name', async () => {
    await renderScreen({ ui: <Studios /> })
    await screen.findByRole('button', { name: TILES.beacon })

    expect(screen.getByRole('header', { name: STUDIOS_COPY.title })).toBeTruthy()
    expect(tiles()).toEqual([TILES.beacon, TILES.harbour, TILES.lantern])
    // Harbour Films has no logo, so its tile says its name; Beacon's logo stands for its own.
    expect(screen.getByText(HARBOUR.name, { includeHiddenElements: true })).toBeTruthy()
    expect(screen.queryByText(BEACON.name, { includeHiddenElements: true })).toBeNull()
    expect(screen.getByText('1 show and 2 movies', { includeHiddenElements: true })).toBeTruthy()
  })

  it('stands two across on a phone held upright, each over what it holds', async () => {
    mockWidth.mockReturnValue(WIDTHS.phone)
    await renderScreen({ ui: <Studios /> })
    const beacon = await screen.findByRole('button', { name: TILES.beacon })

    expect(within(beacon).getByText('1 show and 2 movies')).toBeTruthy()
    const rowOf = (name: string) => screen.getByRole('button', { name }).parent
    expect(rowOf(TILES.harbour)).toBe(beacon.parent)
    expect(rowOf(TILES.lantern)).not.toBe(beacon.parent)
  })

  it("opens a studio's page over every library", async () => {
    await renderScreen({ ui: <Studios /> })
    await fireEvent.press(await screen.findByRole('button', { name: TILES.beacon }))

    expect(mockPush).toHaveBeenCalledWith({
      pathname: APP_ROUTES.studio,
      params: { [APP_ROUTE_PARAMS.studioKey]: BEACON.key },
    })
  })

  it('sorts by name and turns the order round, and keeps the sort', async () => {
    await renderScreen({ ui: <Studios /> })
    await fireEvent.press(await screen.findByRole('button', { name: 'Order: Most first' }))
    expect(tiles()).toEqual([TILES.lantern, TILES.harbour, TILES.beacon])

    // The sort's button lists the fields in the system's sheet.
    jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation(({ options }, choose) => choose(options.indexOf('Name')))
    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Titles' }))
    expect(tiles()).toEqual([TILES.beacon, TILES.harbour, TILES.lantern])
    await fireEvent.press(screen.getByRole('button', { name: 'Order: A to Z' }))
    expect(tiles()).toEqual([TILES.lantern, TILES.harbour, TILES.beacon])
    expect(useStudioSort.getState().sort.field).toBe(STUDIO_SORT_FIELDS.name)
  })

  it('searches the studios by name, says when none matches, and clears the search', async () => {
    await renderScreen({ ui: <Studios /> })
    await screen.findByRole('button', { name: TILES.beacon })
    const field = screen.getByLabelText(STUDIOS_COPY.search)

    await fireEvent.changeText(field, 'harb')
    await screen.findByRole('button', { name: TILES.harbour })
    await fireEvent(field, 'submitEditing')
    expect(tiles()).toEqual([TILES.harbour])

    await fireEvent.changeText(field, 'zzz')
    await fireEvent(field, 'submitEditing')
    expect(await screen.findByText(STUDIOS_COPY.noMatch('zzz'))).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: STUDIOS_COPY.clearSearch }))
    expect(tiles()).toEqual([TILES.beacon, TILES.harbour, TILES.lantern])
  })

  it('says there are none yet on a server with no studio', async () => {
    mockServer.studios = []
    await renderScreen({ ui: <Studios /> })
    expect(await screen.findByText(STUDIOS_COPY.empty)).toBeTruthy()
  })
})
