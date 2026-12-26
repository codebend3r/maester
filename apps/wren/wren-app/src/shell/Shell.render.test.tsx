import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { AUDIO_STATES, useAudioQueue } from '@raven/ui/headless'
import type * as NativeTest from '@/test/nativeWithFakeDisk'
import { formatBytes } from '@raven/core'
import {
  HOME_COPY,
  KIT_COPY,
  LIBRARY_LABELS,
  LIBRARY_PAGE_COPY,
  LIBRARY_SEGMENTS,
  SEARCH_COPY,
  SETTINGS_COPY,
  SHARED_ORDER,
} from '@raven/wren'
import { router as expoRouter } from 'expo-router'
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library'
import { Dimensions } from 'react-native'

import { wrenVersion } from '@/about/version'
import { DOWNLOAD_STATUSES } from '@/downloads/downloadEntries'
import { useDownloads } from '@/downloads/downloadStore'
import { queryClient } from '@/queryClient'
import { BUSY_DOT_TEST_ID } from '@/shell/TabletSidebar'
import { useWrenAccount } from '@raven/wren-native'
import { WREN_PAGES, WREN_ROUTES, collectionPathOf, pageHref } from '@raven/wren-native/headless'
import { LINK_ROUTE } from '@/screens/link/linkRoutes'
import { DOWNLOADED_BYTES, downloadsFor } from '@/test/downloads'
import { PHONE_WINDOW } from '@/test/jestSetup'
import { AIRBAG, LISTENER, OK_COMPUTER, PARANOID, musicApi } from '@raven/wren-native/testing'
import { WREN_TREE } from '@/test/wrenTree'

const mockApi = musicApi()

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => true,
  hideAsync: async () => {},
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof NativeTest>('@/test/nativeWithFakeDisk').nativeWithFakeDisk(),
  isOnCellular: async () => false,
  apiFor: () => mockApi,
  watchNetwork: () => () => undefined,
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

// An 11 inch iPad's window, held sideways.
const TABLET_WINDOW = { width: 1194, height: 834, scale: 2, fontScale: 1 } as const

// The same iPad held upright.
const UPRIGHT_WINDOW = { width: 834, height: 1194, scale: 2, fontScale: 1 } as const

const MINI_PLAYER = 'Now Playing: Airbag, Radiohead'

type DeviceWindow = typeof PHONE_WINDOW | typeof TABLET_WINDOW | typeof UPRIGHT_WINDOW

const holdAs = (window: DeviceWindow) => act(() => Dimensions.set({ window, screen: window }))

// The sidebar's Downloads, by what it says it holds.
const downloadsNamed = (line: string) =>
  KIT_COPY.labelled({ label: LIBRARY_PAGE_COPY.downloads, value: line })

// OK Computer with a track downloaded and another on its way.
const HALF_DOWNLOADED = downloadsFor([
  { track: AIRBAG, status: DOWNLOAD_STATUSES.done },
  { track: PARANOID, status: DOWNLOAD_STATUSES.downloading },
])

const HALF_LINE = KIT_COPY.facts([
  '1 album',
  formatBytes(DOWNLOADED_BYTES),
  LIBRARY_PAGE_COPY.downloading(1),
])

const queueAirbag = async () => {
  await act(async () => useAudioQueue.getState().playTracks({ tracks: [AIRBAG, PARANOID] }))
  await act(async () => useAudioQueue.getState().engine.state(AUDIO_STATES.playing))
}

describe("Wren's shell", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    queryClient.clear()
    useWrenAccount.setState({ session: LISTENER })
    useAudioQueue.getState().clear()
    useDownloads.setState({ entries: {}, playlists: {} })
  })

  afterEach(() => holdAs(PHONE_WINDOW))

  it("draws the phone's four tabs, the one showing selected, and moves between them", async () => {
    await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.home })
    const home = await screen.findByRole('button', { name: 'Home, tab, 1 of 4' })
    expect(home.props.accessibilityState).toEqual(expect.objectContaining({ selected: true }))

    await fireEvent.press(screen.getByRole('button', { name: 'Settings, tab, 4 of 4' }))
    expect(await screen.findByRole('header', { name: 'Settings' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Albums' })).toBeNull()
  })

  it('keeps the tab bar on an album opened from a tab, its tab marked, and a press on a tab puts the album away', async () => {
    const router = await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.search })
    await screen.findByRole('header', { name: SEARCH_COPY.title })
    const album = pageHref({ page: WREN_PAGES.album, id: OK_COMPUTER.id })
    await act(async () => expoRouter.push(album))
    expect(await screen.findByRole('header', { name: OK_COMPUTER.title })).toBeTruthy()
    const search = screen.getByRole('button', { name: 'Search, tab, 3 of 4' })
    expect(search.props.accessibilityState).toEqual(expect.objectContaining({ selected: true }))

    await fireEvent.press(screen.getByRole('button', { name: 'Settings, tab, 4 of 4' }))
    expect(await screen.findByRole('header', { name: SETTINGS_COPY.title })).toBeTruthy()
    expect(router.getPathname()).toBe(WREN_ROUTES.settings)
    expect(expoRouter.canDismiss()).toBe(false)

    await act(async () => expoRouter.push(album))
    await fireEvent.press(screen.getByRole('button', { name: 'Settings, tab, 4 of 4' }))
    expect(router.getPathname()).toBe(WREN_ROUTES.settings)
  })

  it('marks Library on a page opened by its address, and opens a tab from it', async () => {
    const router = await renderRouter(WREN_TREE, {
      initialUrl: collectionPathOf(LIBRARY_SEGMENTS.albums),
    })
    const library = await screen.findByRole('button', { name: 'Library, tab, 2 of 4' })
    expect(library.props.accessibilityState).toEqual(expect.objectContaining({ selected: true }))
    await fireEvent.press(library)
    expect(router.getPathname()).toBe(WREN_ROUTES.library)
  })

  it('draws no tab bar where a TV is signed in', async () => {
    await renderRouter(WREN_TREE, { initialUrl: LINK_ROUTE.path })
    await waitFor(() => expect(screen.queryByRole('button', { name: /, tab, / })).toBeNull())
  })

  it('floats the mini player on the tabs while a track is queued, with its controls', async () => {
    await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.home })
    await screen.findByRole('header', { name: LIBRARY_PAGE_COPY.recent })
    await queueAirbag()

    expect(await screen.findByRole('button', { name: MINI_PLAYER })).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }))
    expect(useAudioQueue.getState().queue.at).toBe(1)
  })

  it("opens each Library category on a page of its own, from the tablet's sidebar", async () => {
    await holdAs(TABLET_WINDOW)
    const router = await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.home })
    await screen.findByRole('header', { name: LIBRARY_PAGE_COPY.recent })
    expect(screen.queryByRole('button', { name: 'Home, tab, 1 of 4' })).toBeNull()

    await fireEvent.press(screen.getByRole('link', { name: 'Albums' }))
    expect(await screen.findByRole('header', { name: 'Albums' })).toBeTruthy()
    expect(router.getPathname()).toBe(collectionPathOf(LIBRARY_SEGMENTS.albums))
    expect(screen.getByRole('link', { name: 'Albums' }).props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true }),
    )
  })

  it('keeps Downloads third in the sidebar, listed once, with nothing downloaded', async () => {
    await holdAs(TABLET_WINDOW)
    await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.library })
    await screen.findByRole('header', { name: LIBRARY_PAGE_COPY.recent })
    const places = [
      HOME_COPY.title,
      SEARCH_COPY.title,
      downloadsNamed(LIBRARY_PAGE_COPY.noneYet),
      ...SHARED_ORDER.map((segment) => LIBRARY_LABELS[segment]),
      SETTINGS_COPY.title,
    ]
    const names = screen
      .getAllByRole('link')
      .map((link) => String(link.props.accessibilityLabel ?? ''))
    expect(names.slice(0, places.length)).toEqual(places)
  })

  it('counts the downloads in the sidebar, and marks Downloads while it shows', async () => {
    useDownloads.setState({ entries: HALF_DOWNLOADED })
    await holdAs(TABLET_WINDOW)
    const router = await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.home })
    const downloads = await screen.findByRole('link', { name: downloadsNamed(HALF_LINE) })
    expect(within(downloads).getByText('1')).toBeTruthy()
    expect(within(downloads).queryByTestId(BUSY_DOT_TEST_ID)).toBeNull()

    await fireEvent.press(downloads)
    expect(await screen.findByRole('header', { name: LIBRARY_PAGE_COPY.downloads })).toBeTruthy()
    expect(router.getPathname()).toBe(collectionPathOf(LIBRARY_SEGMENTS.downloads))
    expect(
      screen.getByRole('link', { name: downloadsNamed(HALF_LINE) }).props.accessibilityState,
    ).toEqual(expect.objectContaining({ selected: true }))
  })

  it('dots Downloads on the rail while something downloads, and says so aloud', async () => {
    useDownloads.setState({ entries: HALF_DOWNLOADED })
    await holdAs(UPRIGHT_WINDOW)
    await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.home })
    const busy = await screen.findByRole('link', { name: downloadsNamed(HALF_LINE) })
    expect(within(busy).getByTestId(BUSY_DOT_TEST_ID)).toBeTruthy()
    expect(within(busy).queryByText('1')).toBeNull()

    await act(async () =>
      useDownloads.setState({
        entries: downloadsFor([{ track: AIRBAG, status: DOWNLOAD_STATUSES.done }]),
      }),
    )
    expect(
      screen.getByRole('link', {
        name: downloadsNamed(KIT_COPY.facts(['1 album', formatBytes(DOWNLOADED_BYTES)])),
      }),
    ).toBeTruthy()
    expect(screen.queryByTestId(BUSY_DOT_TEST_ID)).toBeNull()
  })

  it("shows Wren's version at the foot of the tablet's sidebar", async () => {
    await holdAs(TABLET_WINDOW)
    await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.home })
    await screen.findByRole('header', { name: LIBRARY_PAGE_COPY.recent })
    expect(screen.getByText(SETTINGS_COPY.versionOf(wrenVersion))).toBeTruthy()
  })

  it("plays from the tablet's player bar in place of the mini player", async () => {
    await holdAs(TABLET_WINDOW)
    await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.home })
    await screen.findByRole('header', { name: LIBRARY_PAGE_COPY.recent })
    await queueAirbag()

    expect(await screen.findAllByRole('button', { name: MINI_PLAYER })).toHaveLength(1)
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }))
    expect(useAudioQueue.getState().state).toBe(AUDIO_STATES.paused)
    await fireEvent.press(screen.getByRole('button', { name: 'Lyrics' }))
    expect(await screen.findByRole('header', { name: AIRBAG.title })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Albums' })).toBeNull()
  })
})
