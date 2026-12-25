import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  type AlbumSummary,
  DATE_FORMATS,
  MUSIC_SORT_LABELS,
  MUSIC_SORTS,
  type PlaylistDetails,
  albumCardDetail,
  artistNames,
} from '@raven/core'
import { playingTrackOf, useAudioQueue } from '@raven/ui/headless'
import {
  COVER_SIZES,
  KIT_COPY,
  LIBRARY_PAGE_COPY,
  LIBRARY_SEGMENTS,
  NEW_PLAYLIST_COPY,
  DEFAULT_SHARED_PREFS,
} from '@raven/wren'
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library'

import { queryClient } from '@/queryClient'
import { accountServers, useSongProgress, useWrenAccount } from '@raven/wren-native'
import { WREN_PAGES, collectionPathOf } from '@raven/wren-native/headless'
import { useWrenPrefs } from '@/stores/wrenPrefs'
import {
  AIRBAG,
  LISTENER,
  LUCKY,
  MIXTAPE,
  OK_COMPUTER,
  RADIOHEAD,
  keepSongs,
  musicApi,
} from '@raven/wren-native/testing'
import type * as NativeMock from '@/test/nativeMock'
import { pagePathOf } from '@/test/routes'
import { WREN_TREE } from '@/test/wrenTree'

const ROAD_TRIP: PlaylistDetails = {
  playlist: { ...MIXTAPE, id: 12, name: 'Road trip', trackCount: 0, duration: 0 },
  tracks: [],
}

type CreateProps = { name: string }

const mockApi = {
  ...musicApi(),
  createPlaylist: jest.fn(async (_props: CreateProps): Promise<PlaylistDetails> => ROAD_TRIP),
}

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => true,
  hideAsync: async () => {},
}))
jest.mock('@raven/native', () =>
  jest.requireActual<typeof NativeMock>('@/test/nativeMock').nativeModuleMock({
    apiOf: () => mockApi,
  }),
)

const ALBUM_TILE = KIT_COPY.labelled({
  label: OK_COMPUTER.title,
  value: artistNames(OK_COMPUTER),
})

const open = (kind: (typeof LIBRARY_SEGMENTS)[keyof typeof LIBRARY_SEGMENTS]) =>
  renderRouter(WREN_TREE, { initialUrl: collectionPathOf(kind) })

describe('Collection', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    queryClient.clear()
    useAudioQueue.getState().clear()
    useWrenAccount.setState({ session: LISTENER })
    useWrenPrefs.setState(DEFAULT_SHARED_PREFS)
    useSongProgress.setState({ songs: [] })
  })

  it('lists the albums as tiles that open their page', async () => {
    const router = await open(LIBRARY_SEGMENTS.albums)
    expect(await screen.findByRole('header', { name: LIBRARY_PAGE_COPY.albums })).toBeTruthy()
    await fireEvent.press(
      await screen.findByRole('button', {
        name: KIT_COPY.labelled({ label: ALBUM_TILE, value: String(OK_COMPUTER.year) }),
      }),
    )
    expect(router.getPathname()).toBe(pagePathOf({ page: WREN_PAGES.album, id: OK_COMPUTER.id }))
  })

  describe("Albums' dates", () => {
    const DATED: AlbumSummary = { ...OK_COMPUTER, releaseDate: '1997-05-21' }

    const tileOf = (date: string) =>
      screen.findByRole('button', { name: KIT_COPY.labelled({ label: ALBUM_TILE, value: date }) })

    afterEach(() => {
      mockApi.listAlbums.mockResolvedValue([OK_COMPUTER])
    })

    it('shows each album the day it came out, the month first until the account says otherwise', async () => {
      mockApi.listAlbums.mockResolvedValue([DATED])
      await open(LIBRARY_SEGMENTS.albums)
      expect(await tileOf('May 21, 1997')).toBeTruthy()
      expect(screen.getByText('May 21, 1997')).toBeTruthy()
    })

    it('shows the date the order picked goes by and nothing else, as the account writes dates', async () => {
      mockApi.listAlbums.mockResolvedValue([DATED])
      const format = DATE_FORMATS.dayFirst
      const read = jest
        .spyOn(accountServers, 'readPreferences')
        .mockResolvedValue({ showPinServers: false, dateFormat: format })
      await open(LIBRARY_SEGMENTS.albums)
      expect(await tileOf('21 May 1997')).toBeTruthy()

      await fireEvent.press(
        screen.getByRole('button', {
          name: LIBRARY_PAGE_COPY.sortLabel(MUSIC_SORT_LABELS[MUSIC_SORTS.title]),
        }),
      )
      await fireEvent.press(
        await screen.findByRole('radio', { name: MUSIC_SORT_LABELS[MUSIC_SORTS.added] }),
      )
      const added = albumCardDetail({ album: DATED, sort: MUSIC_SORTS.added, format }) ?? ''
      expect(await tileOf(added)).toBeTruthy()
      expect(screen.queryByText('21 May 1997')).toBeNull()
      read.mockRestore()
    })
  })

  it('lists the genres, each opening its albums alone', async () => {
    mockApi.listAlbums.mockResolvedValue([
      { ...OK_COMPUTER, genres: ['Rock'] },
      { ...OK_COMPUTER, id: 8, title: 'Amnesiac', genres: ['Electronic'] },
    ])
    await open(LIBRARY_SEGMENTS.genres)
    await fireEvent.press(await screen.findByRole('button', { name: /^Rock, / }))
    expect(await screen.findByRole('header', { name: 'Rock' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: new RegExp(OK_COMPUTER.title) })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Amnesiac/ })).toBeNull()
    mockApi.listAlbums.mockResolvedValue([OK_COMPUTER])
  })

  it('opens Albums for Downloads, which a TV has none of', async () => {
    await open(LIBRARY_SEGMENTS.downloads)
    expect(await screen.findByRole('header', { name: LIBRARY_PAGE_COPY.albums })).toBeTruthy()
  })

  it("keeps the cover size picked from Albums' sheet", async () => {
    await open(LIBRARY_SEGMENTS.albums)
    await fireEvent.press(
      await screen.findByRole('button', {
        name: LIBRARY_PAGE_COPY.coverSizeLabel(LIBRARY_PAGE_COPY.coverSizes[COVER_SIZES.medium]),
      }),
    )
    await fireEvent.press(
      await screen.findByRole('radio', { name: LIBRARY_PAGE_COPY.coverSizes[COVER_SIZES.large] }),
    )
    expect(useWrenPrefs.getState().coverSize).toBe(COVER_SIZES.large)
  })

  it("offers raven's sorts from the sort button", async () => {
    await open(LIBRARY_SEGMENTS.albums)
    await fireEvent.press(
      await screen.findByRole('button', {
        name: LIBRARY_PAGE_COPY.sortLabel(MUSIC_SORT_LABELS[MUSIC_SORTS.title]),
      }),
    )
    await fireEvent.press(
      await screen.findByRole('radio', { name: MUSIC_SORT_LABELS[MUSIC_SORTS.year] }),
    )
    expect(
      await screen.findByRole('button', {
        name: LIBRARY_PAGE_COPY.sortLabel(MUSIC_SORT_LABELS[MUSIC_SORTS.year]),
      }),
    ).toBeTruthy()
  })

  it('lists the artists as tiles that open their page', async () => {
    const router = await open(LIBRARY_SEGMENTS.artists)
    await fireEvent.press(
      await screen.findByRole('button', { name: new RegExp(`^${RADIOHEAD.name}`) }),
    )
    expect(router.getPathname()).toBe(pagePathOf({ page: WREN_PAGES.artist, id: RADIOHEAD.id }))
  })

  it('plays the songs from the row pressed', async () => {
    await open(LIBRARY_SEGMENTS.songs)
    await fireEvent.press(await screen.findByRole('button', { name: AIRBAG.title }))
    expect(playingTrackOf(useAudioQueue.getState())?.id).toBe(AIRBAG.id)
  })

  it('lists the songs this TV left partway, and plays from one', async () => {
    keepSongs({ partway: [AIRBAG] })
    await open(LIBRARY_SEGMENTS.inProgress)
    await fireEvent.press(await screen.findByRole('button', { name: AIRBAG.title }))
    expect(playingTrackOf(useAudioQueue.getState())?.id).toBe(AIRBAG.id)
    expect(mockApi.listInProgress).not.toHaveBeenCalled()
  })

  it('lists the songs this TV played to their end, and none it left partway', async () => {
    keepSongs({ finished: [AIRBAG], partway: [LUCKY] })
    await open(LIBRARY_SEGMENTS.finished)
    expect(await screen.findByRole('button', { name: AIRBAG.title })).toBeTruthy()
    expect(screen.queryByRole('button', { name: LUCKY.title })).toBeNull()
    expect(mockApi.listHistory).not.toHaveBeenCalled()
  })

  it('makes a playlist from New playlist and opens it', async () => {
    const router = await open(LIBRARY_SEGMENTS.playlists)
    expect(await screen.findByRole('button', { name: new RegExp(`^${MIXTAPE.name}`) })).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: NEW_PLAYLIST_COPY.title }))
    await fireEvent.changeText(
      await screen.findByLabelText(NEW_PLAYLIST_COPY.name),
      ROAD_TRIP.playlist.name,
    )
    await fireEvent.press(screen.getByRole('button', { name: NEW_PLAYLIST_COPY.create }))
    expect(mockApi.createPlaylist).toHaveBeenCalled()
    expect(router.getPathname()).toBe(
      pagePathOf({ page: WREN_PAGES.playlist, id: ROAD_TRIP.playlist.id }),
    )
  })
})
