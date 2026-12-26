import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { LIBRARY_DOWNLOADS_SORTS } from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { useAudioQueue } from '@raven/ui/headless'
import { act, fireEvent, screen } from '@testing-library/react-native'
import { Alert } from 'react-native'

import { DOWNLOAD_COPY } from '@/downloads/copy'
import {
  DOWNLOAD_STATES,
  type DownloadEntry,
  type DownloadGroup,
  type DownloadLibrary,
  GROUP_KINDS,
} from '@/downloads/downloadEntries'
import type * as DevicePlatform from '@/platform/devicePlatform'
import { DEVICE_KINDS, type DeviceKind } from '@/platform/platform'
import { APP_ROUTE_PARAMS, ROUTE_TARGETS, hrefOf } from '@/routes'
import { Library } from '@/screens/Library'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { useDownloads } from '@/stores/downloads'
import { answerSheet } from '@/test/actionSheet'
import {
  ALBUM_GROUP,
  DONE_STATUS,
  SEASON_GROUP,
  SERIES_LIBRARY,
  recordOf,
  trackEntryOf,
  videoEntryOf,
} from '@/test/downloadFixtures'
import { FILMS, NAS } from '@/test/homeServer'
import { libraryApi } from '@/test/libraryServer'
import { AIRBAG, MUSIC, OK_COMPUTER, PARANOID, musicApi } from '@/test/musicServer'
import { renderScreen } from '@/test/renderScreen'

// The server whose one library is Music: each server's client is made once, so it needs its own.
const mockMusicServerId = 'music-nas'
const MUSIC_NAS: AppServer = { ...NAS, id: mockMusicServerId, name: 'Music NAS' }

const mockPush = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({}))
const WIDTHS = { phone: 390, upright: 834 } as const
const mockWidth = jest.fn<() => number>(() => WIDTHS.phone)
const mockDeviceKind = jest.fn<() => DeviceKind>(() => DEVICE_KINDS.iphone)
const mockVideoApi = jest.fn(() =>
  libraryApi({
    record: () => undefined,
    libraries: () => [],
    sagas: () => [],
    favourites: () => [],
    finished: () => [],
    reads: async () => undefined,
  }),
)
const mockMusicApi = jest.fn(() => musicApi({ hear: () => undefined }))

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams(),
}))
jest.mock('@/platform/devicePlatform', () => ({
  ...jest.requireActual<typeof DevicePlatform>('@/platform/devicePlatform'),
  deviceKind: () => mockDeviceKind(),
}))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth(), height: 844, scale: 3, fontScale: 1 }),
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: ({ server }: ApiForProps) =>
    server.id === mockMusicServerId ? mockMusicApi() : mockVideoApi(),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

const FILMS_FILED: DownloadLibrary = { ...SERIES_LIBRARY, id: FILMS.id, name: FILMS.name }
const MUSIC_FILED: DownloadLibrary = { ...SERIES_LIBRARY, id: MUSIC.id, name: MUSIC.name }

const MOVIE_GROUP: DownloadGroup = {
  kind: GROUP_KINDS.movie,
  id: 40,
  title: 'Dunkirk',
  season: null,
  library: FILMS_FILED,
}

// A movie of Films, whole on the device.
const MOVIE = {
  ...videoEntryOf({ id: 8, status: DONE_STATUS, addedAt: 1, group: MOVIE_GROUP }),
  title: 'Dunkirk',
}

// Two episodes of a season filed under Films, asked for after the movie.
const EPISODES = [1, 2].map((id) =>
  videoEntryOf({
    id,
    status: DONE_STATUS,
    addedAt: 5,
    group: { ...SEASON_GROUP, library: FILMS_FILED },
  }),
)

const FAILED = videoEntryOf({
  id: 3,
  status: { state: DOWNLOAD_STATES.failed, message: 'The server stopped answering.' },
  group: { ...SEASON_GROUP, library: FILMS_FILED },
})

// Puts `entries` on this device, from the server in use.
const keep = (entries: readonly DownloadEntry[]) => {
  const serverId = useActiveServer.getState().activeId ?? NAS.id
  useDownloads.setState({ entries: recordOf(entries.map((entry) => ({ ...entry, serverId }))) })
}

type OpenLibraryProps = { id: number }

const openLibrary = async ({ id }: OpenLibraryProps) => {
  mockParams.mockReturnValue({ [APP_ROUTE_PARAMS.id]: String(id) })
  await renderScreen({ ui: <Library /> })
}

// Opens Films on an iPad held upright, and its Downloads page.
const openOnTablet = async () => {
  mockWidth.mockReturnValue(WIDTHS.upright)
  mockDeviceKind.mockReturnValue(DEVICE_KINDS.ipad)
  await openLibrary({ id: FILMS.id })
  await fireEvent.press(await screen.findByRole('button', { name: 'Show Downloads' }))
}

// Opens Films on a phone, and its Downloads page from the pages' sheet; answers what the sheet offered.
const openOnPhone = async () => {
  await openLibrary({ id: FILMS.id })
  const offered = answerSheet({ answer: 'Downloads, 4' })
  await fireEvent.press(await screen.findByRole('button', { name: 'Section: All' }))
  return offered
}

// Answers the alert that asks before a delete with its Delete.
const agreeToDelete = () =>
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(({ text }) => text === DOWNLOAD_COPY.deleteDownload)?.onPress?.()
  })

// The names of the pages' pills, in the order they stand.
const pagePills = (): string[] =>
  screen
    .getAllByRole('button')
    .map((button) => String(button.props.accessibilityLabel))
    .filter((label) => /^Show (?!search)/.test(label))

describe("a library's Downloads page", () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    jest.clearAllMocks()
    mockWidth.mockReturnValue(WIDTHS.phone)
    mockDeviceKind.mockReturnValue(DEVICE_KINDS.iphone)
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    useAudioQueue.getState().clear()
    useDownloads.setState({ entries: {} })
    useAppPrefs.setState(DEFAULT_APP_PREFS)
  })

  it('is listed after Favourites, and only while the library has downloads here', async () => {
    mockWidth.mockReturnValue(WIDTHS.upright)
    keep([{ ...MOVIE, group: { ...MOVIE_GROUP, library: SERIES_LIBRARY } }])
    await openLibrary({ id: FILMS.id })
    await screen.findByRole('button', { name: 'Show Favourites' })
    expect(pagePills()).not.toContain('Show Downloads')

    await act(async () => keep([MOVIE]))
    const pills = pagePills()
    expect(pills.indexOf('Show Downloads')).toBe(pills.indexOf('Show Favourites') + 1)
  })

  it("says how much is on the phone, and keeps a file's Play and Delete behind More", async () => {
    keep([MOVIE, ...EPISODES, FAILED])
    const offered = await openOnPhone()
    expect(offered[0]).toContain('Downloads, 4')
    expect(await screen.findByText('4 downloads · 6.0 GB on this iPhone')).toBeTruthy()
    expect(screen.getByText('Season 1 · 2 episodes · 4.0 GB')).toBeTruthy()

    const sheet = answerSheet({ answer: DOWNLOAD_COPY.play })
    await fireEvent.press(screen.getByRole('button', { name: DOWNLOAD_COPY.moreOf('Episode 2') }))
    expect(sheet[0]).toEqual(
      expect.arrayContaining([DOWNLOAD_COPY.play, DOWNLOAD_COPY.deleteDownload]),
    )
    expect(mockPush).toHaveBeenCalledWith(hrefOf({ kind: ROUTE_TARGETS.play, mediaId: 2, at: 0 }))
  })

  it('offers a failed download again, as Downloads does', async () => {
    keep([MOVIE, ...EPISODES, FAILED])
    await openOnPhone()
    expect(await screen.findByText(/The server stopped answering/)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: new RegExp(`${DOWNLOAD_COPY.retryDownload}|Retry`) }),
    ).toBeTruthy()
  })

  it('stands Play and Delete as buttons on an iPad, a movie with no files under it', async () => {
    keep([MOVIE, ...EPISODES])
    await openOnTablet()
    expect(await screen.findByText('3 downloads · 6.0 GB on this iPad')).toBeTruthy()
    // The movie and the season, each with the one resolution its files share.
    expect(screen.getAllByText('1080p')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: DOWNLOAD_COPY.moreOf('Dunkirk') })).toBeNull()

    const playing = screen.getAllByRole('button', { name: DOWNLOAD_COPY.playTitle('Dunkirk') })
    expect(playing).toHaveLength(1)
    await fireEvent.press(
      screen.getByRole('button', { name: DOWNLOAD_COPY.playTitle('Episode 1') }),
    )
    expect(mockPush).toHaveBeenCalledWith(hrefOf({ kind: ROUTE_TARGETS.play, mediaId: 1, at: 0 }))
    expect(
      screen.getByRole('button', { name: DOWNLOAD_COPY.deleteTitle('Episode 1') }),
    ).toBeTruthy()
  })

  it('lists its titles by the newest download until another order is picked', async () => {
    keep([MOVIE, ...EPISODES])
    await openOnTablet()
    const titles = () => screen.getAllByText(/^(Dunkirk|Lucky)$/).map(({ children }) => children[0])
    expect(titles()).toEqual(['Lucky', 'Dunkirk'])
    const chip = screen.getByRole('button', { name: 'Sort: Newest download' })
    const offered = answerSheet({ answer: 'Title' })
    await fireEvent.press(chip)
    expect(offered).toHaveLength(1)
    expect(titles()).toEqual(['Dunkirk', 'Lucky'])
  })

  it('opens in the order last picked, in whichever library that was', async () => {
    useAppPrefs.setState({ libraryDownloadsSort: LIBRARY_DOWNLOADS_SORTS.title })
    keep([MOVIE, ...EPISODES])
    await openOnTablet()
    expect(screen.getByRole('button', { name: 'Sort: Title' })).toBeTruthy()
    const titles = screen.getAllByText(/^(Dunkirk|Lucky)$/).map(({ children }) => children[0])
    expect(titles).toEqual(['Dunkirk', 'Lucky'])

    answerSheet({ answer: 'Newest download' })
    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Title' }))
    expect(useAppPrefs.getState().libraryDownloadsSort).toBe(LIBRARY_DOWNLOADS_SORTS.newest)
  })

  it('goes back to the opening page as its last download is deleted, and stays there', async () => {
    keep([MOVIE])
    await openOnTablet()
    await screen.findByText('1 download · 2.0 GB on this iPad')
    const asked = agreeToDelete()
    await fireEvent.press(
      screen.getByRole('button', { name: DOWNLOAD_COPY.deleteTitle('Dunkirk') }),
    )
    expect(asked).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('button', { name: 'Night Train' })).toBeTruthy()
    expect(pagePills()).not.toContain('Show Downloads')

    await act(async () => keep([MOVIE]))
    expect(pagePills()).toContain('Show Downloads')
    expect(screen.queryByText('1 download · 2.0 GB on this iPad')).toBeNull()
  })

  it("stands last among a music library's pages, and plays an album's track from the device", async () => {
    mockWidth.mockReturnValue(WIDTHS.upright)
    mockDeviceKind.mockReturnValue(DEVICE_KINDS.androidPhone)
    useActiveServer.setState({ servers: [NAS, MUSIC_NAS], activeId: MUSIC_NAS.id })
    keep(
      [AIRBAG, PARANOID].map((track) => ({
        ...trackEntryOf({ track, addedAt: 1 }),
        group: { ...ALBUM_GROUP, library: MUSIC_FILED },
      })),
    )
    await openLibrary({ id: MUSIC.id })
    await screen.findByText(OK_COMPUTER.title)
    expect(pagePills()).toEqual(['Show Albums', 'Show Artists', 'Show Playlists', 'Show Downloads'])
    await fireEvent.press(screen.getByRole('button', { name: 'Show Downloads' }))
    expect(await screen.findByText('2 downloads · 60.0 MB on this phone')).toBeTruthy()

    await fireEvent.press(
      screen.getByRole('button', { name: DOWNLOAD_COPY.playTitle(PARANOID.title) }),
    )
    const queue = useAudioQueue.getState()
    expect(Object.values(queue.tracks).map(({ id }) => id)).toEqual([AIRBAG.id, PARANOID.id])
  })
})
