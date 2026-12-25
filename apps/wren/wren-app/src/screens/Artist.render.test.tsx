import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  type AlbumSummary,
  DATE_FORMATS,
  MUSIC_SORTS,
  MUSIC_SORT_LABELS,
  type MusicSort,
  QUEUE_SOURCE_KINDS,
  albumCardDetail,
} from '@raven/core'
import type * as NativeTest from '@/test/nativeWithFakeDisk'
import { useAudioQueue } from '@raven/ui/headless'
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library'
import { Dimensions } from 'react-native'

import {
  ARTIST_COPY,
  DETAIL_COPY,
  KIT_COPY,
  LIBRARY_PAGE_COPY,
  PLAYER_COPY,
  TRACK_MENU_COPY,
} from '@raven/wren'
import { RADIOHEAD_PAGE } from '@raven/wren/testing'
import { queryClient } from '@/queryClient'
import { accountServers, useWrenAccount } from '@raven/wren-native'
import { WREN_PAGES } from '@raven/wren-native/headless'
import { PHONE_WINDOW } from '@/test/jestSetup'
import {
  LISTENER,
  LISTENER_ACCOUNT,
  OK_COMPUTER,
  OK_COMPUTER_PAGE,
  RADIOHEAD,
  RADIOHEAD_BACKGROUNDS,
  musicApi,
} from '@raven/wren-native/testing'
import { pagePathOf } from '@/test/routes'
import { WREN_TREE } from '@/test/wrenTree'

const mockApi = { ...musicApi(), artistPhotoUrl: (): string | null => null }
const playTracks = jest.fn<ReturnType<typeof useAudioQueue.getState>['playTracks']>()
const addToQueue = jest.fn<ReturnType<typeof useAudioQueue.getState>['addToQueue']>()

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => true,
  hideAsync: async () => {},
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof NativeTest>('@/test/nativeWithFakeDisk').nativeWithFakeDisk(),
  apiFor: () => mockApi,
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

const ARTIST_URL = pagePathOf({ page: WREN_PAGES.artist, id: RADIOHEAD.id })

const TABLET_WINDOW = { width: 1194, height: 834, scale: 2, fontScale: 1 } as const

// OK Computer's tile on the artist's page: its title, its artist, then the year it came out.
const OK_COMPUTER_TILE = KIT_COPY.labelled({
  label: KIT_COPY.labelled({ label: OK_COMPUTER.title, value: RADIOHEAD.name }),
  value: String(OK_COMPUTER.year),
})

describe('Artist', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockApi.getMe.mockResolvedValue(LISTENER_ACCOUNT)
    mockApi.listArtistBackgrounds.mockResolvedValue(RADIOHEAD_BACKGROUNDS)
    queryClient.clear()
    useWrenAccount.setState({ session: LISTENER })
    useAudioQueue.setState({ playTracks, addToQueue })
  })

  afterEach(() => {
    Dimensions.set({ window: PHONE_WINDOW, screen: PHONE_WINDOW })
  })

  it('names the artist with their counts, follows them, and opens one of their albums', async () => {
    const router = await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
    expect(await screen.findByRole('header', { name: RADIOHEAD.name })).toBeTruthy()
    expect(screen.getByText('1 album · 3 songs')).toBeTruthy()
    expect(screen.getByRole('header', { name: ARTIST_COPY.albums })).toBeTruthy()
    expect(screen.queryByRole('header', { name: ARTIST_COPY.appearsOn })).toBeNull()

    await fireEvent.press(screen.getByRole('switch', { name: PLAYER_COPY.follow }))
    expect(mockApi.setArtistFavourite).toHaveBeenCalledWith({
      artistId: RADIOHEAD.id,
      favourite: true,
    })

    await fireEvent.press(screen.getByRole('button', { name: OK_COMPUTER_TILE }))
    expect(await screen.findByRole('header', { name: OK_COMPUTER.title })).toBeTruthy()
    expect(router.getPathname()).toBe(pagePathOf({ page: WREN_PAGES.album, id: OK_COMPUTER.id }))
  })

  it("plays and shuffles the artist's albums, read as they are asked for", async () => {
    await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
    await fireEvent.press(await screen.findByRole('button', { name: PLAYER_COPY.play }))
    const source = { kind: QUEUE_SOURCE_KINDS.artist, id: RADIOHEAD.id }
    await waitFor(() =>
      expect(playTracks).toHaveBeenCalledWith({
        tracks: OK_COMPUTER_PAGE.tracks,
        source,
        isShuffled: false,
      }),
    )
    expect(mockApi.getAlbum).toHaveBeenCalledWith(OK_COMPUTER.id)

    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.shuffle }))
    await waitFor(() =>
      expect(playTracks).toHaveBeenLastCalledWith({
        tracks: OK_COMPUTER_PAGE.tracks,
        source,
        isShuffled: true,
      }),
    )
  })

  it("adds the artist's songs to the queue from More", async () => {
    await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
    await fireEvent.press(await screen.findByRole('button', { name: DETAIL_COPY.more }))
    await fireEvent.press(await screen.findByRole('button', { name: TRACK_MENU_COPY.addToQueue }))
    await waitFor(() => expect(addToQueue).toHaveBeenCalledWith(OK_COMPUTER_PAGE.tracks))
  })

  describe('the order of their albums', () => {
    const KID_A: AlbumSummary = {
      ...OK_COMPUTER,
      id: OK_COMPUTER.id + 1,
      title: 'Kid A',
      sortTitle: 'Kid A',
      year: 2000,
      releaseDate: '2000-10-02',
      addedAt: '2025-06-01T12:00:00Z',
    }
    const GUEST: AlbumSummary = { ...OK_COMPUTER, id: OK_COMPUTER.id + 2, title: 'Help' }
    const LATER_GUEST: AlbumSummary = { ...KID_A, id: OK_COMPUTER.id + 3, title: 'Later' }
    const TITLES = [KID_A, OK_COMPUTER, GUEST, LATER_GUEST].map(({ title }) => title)

    const sortButtonOf = (sort: MusicSort): string =>
      LIBRARY_PAGE_COPY.sortLabel(MUSIC_SORT_LABELS[sort])

    // The albums' titles in the order drawn: the artist's own, then the ones they appear on.
    const shownTitles = () =>
      screen
        .getAllByText(new RegExp(`^(${TITLES.join('|')})$`))
        .map((title) => title.props.children)

    type PickProps = { from: MusicSort; to: MusicSort }

    const pick = async ({ from, to }: PickProps) => {
      await fireEvent.press(screen.getByRole('button', { name: sortButtonOf(from) }))
      await fireEvent.press(await screen.findByRole('radio', { name: MUSIC_SORT_LABELS[to] }))
    }

    afterEach(() => {
      mockApi.getArtist.mockResolvedValue(RADIOHEAD_PAGE)
    })

    it('opens latest released first, and puts both lists in the order picked', async () => {
      mockApi.getArtist.mockResolvedValue({
        ...RADIOHEAD_PAGE,
        albums: [OK_COMPUTER, KID_A],
        appearsOn: [GUEST, LATER_GUEST],
      })
      await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
      expect(
        await screen.findByRole('button', { name: sortButtonOf(MUSIC_SORTS.release) }),
      ).toBeTruthy()
      expect(shownTitles()).toEqual([
        KID_A.title,
        OK_COMPUTER.title,
        LATER_GUEST.title,
        GUEST.title,
      ])

      await pick({ from: MUSIC_SORTS.release, to: MUSIC_SORTS.year })
      expect(shownTitles()).toEqual([
        OK_COMPUTER.title,
        KID_A.title,
        GUEST.title,
        LATER_GUEST.title,
      ])

      await pick({ from: MUSIC_SORTS.year, to: MUSIC_SORTS.random })
      expect(shownTitles().toSorted()).toEqual(TITLES.toSorted())
    })

    it('shows each album its artists and the date the order goes by, as the account writes dates', async () => {
      const format = DATE_FORMATS.dayFirst
      const read = jest
        .spyOn(accountServers, 'readPreferences')
        .mockResolvedValue({ showPinServers: false, dateFormat: format })
      mockApi.getArtist.mockResolvedValue({ ...RADIOHEAD_PAGE, albums: [KID_A] })
      await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
      const tileOf = (date: string) =>
        screen.findByRole('button', { name: `${KID_A.title}, ${RADIOHEAD.name}, ${date}` })
      expect(await tileOf('2 Oct 2000')).toBeTruthy()

      await pick({ from: MUSIC_SORTS.release, to: MUSIC_SORTS.added })
      const added = albumCardDetail({ album: KID_A, sort: MUSIC_SORTS.added, format }) ?? ''
      expect(await tileOf(added)).toBeTruthy()
      expect(screen.queryByText('2 Oct 2000')).toBeNull()
      read.mockRestore()
    })

    it('has no sort for an artist with no albums', async () => {
      mockApi.getArtist.mockResolvedValue({ ...RADIOHEAD_PAGE, albums: [], appearsOn: [] })
      await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
      expect(await screen.findByRole('header', { name: RADIOHEAD.name })).toBeTruthy()
      expect(screen.queryByRole('button', { name: sortButtonOf(MUSIC_SORTS.release) })).toBeNull()
    })
  })

  it('gives the owner, and no one else, a button to edit the background image', async () => {
    await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
    expect(await screen.findByRole('header', { name: RADIOHEAD.name })).toBeTruthy()
    expect(mockApi.getMe).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: ARTIST_COPY.editBackground })).toBeNull()
  })

  it('lists the background options, marks the one worn, and sets the one pressed', async () => {
    mockApi.getMe.mockResolvedValue({ ...LISTENER_ACCOUNT, isOwner: true })
    await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
    await fireEvent.press(await screen.findByRole('button', { name: ARTIST_COPY.editBackground }))

    const [photo, cover] = RADIOHEAD_BACKGROUNDS.options
    const worn = await screen.findByRole('radio', {
      name: ARTIST_COPY.backgroundOption({ kind: cover!.kind, position: 2 }),
    })
    expect(worn.props.accessibilityState).toEqual(expect.objectContaining({ checked: true }))
    expect(mockApi.listArtistBackgrounds).toHaveBeenCalledWith(RADIOHEAD.id)

    await fireEvent.press(
      screen.getByRole('radio', {
        name: ARTIST_COPY.backgroundOption({ kind: photo!.kind, position: 1 }),
      }),
    )
    await waitFor(() =>
      expect(mockApi.setArtistBackground).toHaveBeenCalledWith({
        artistId: RADIOHEAD.id,
        key: photo!.key,
      }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('radio', { name: ARTIST_COPY.backgroundDefault })).toBeNull(),
    )
  })

  it('goes back to the default photo with null', async () => {
    mockApi.getMe.mockResolvedValue({ ...LISTENER_ACCOUNT, isOwner: true })
    await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
    await fireEvent.press(await screen.findByRole('button', { name: ARTIST_COPY.editBackground }))
    await fireEvent.press(await screen.findByRole('radio', { name: ARTIST_COPY.backgroundDefault }))
    await waitFor(() =>
      expect(mockApi.setArtistBackground).toHaveBeenCalledWith({
        artistId: RADIOHEAD.id,
        key: null,
      }),
    )
  })

  it('says so when the pictures cannot be loaded', async () => {
    mockApi.getMe.mockResolvedValue({ ...LISTENER_ACCOUNT, isOwner: true })
    mockApi.listArtistBackgrounds.mockRejectedValue(new Error('down'))
    await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
    await fireEvent.press(await screen.findByRole('button', { name: ARTIST_COPY.editBackground }))
    expect(await screen.findByText(ARTIST_COPY.backgroundFailed)).toBeTruthy()
  })

  it('draws the hero and the albums on a tablet', async () => {
    Dimensions.set({ window: TABLET_WINDOW, screen: TABLET_WINDOW })
    await renderRouter(WREN_TREE, { initialUrl: ARTIST_URL })
    expect(await screen.findByRole('header', { name: RADIOHEAD.name })).toBeTruthy()
    expect(screen.getByRole('button', { name: PLAYER_COPY.play })).toBeTruthy()
    expect(screen.getByRole('button', { name: OK_COMPUTER_TILE })).toBeTruthy()
  })
})
