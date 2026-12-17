import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  ApiError,
  AUDIO_BITRATES,
  type PlaylistDetails,
  type PlaylistInput,
  QUEUE_SOURCE_KINDS,
} from '@raven/core'
import type * as NativeTest from '@/test/nativeWithFakeDisk'
import { RAVEN_SERVER, downloadKeyOf } from '@raven/native/headless'
import { useAudioQueue } from '@raven/ui/headless'
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library'
import { Dimensions } from 'react-native'
import { HTTP_STATUSES } from '@shared/http'

import {
  ALBUM_COPY,
  DETAIL_COPY,
  DOWNLOAD_BUTTON_COPY,
  KIT_COPY,
  NEW_PLAYLIST_COPY,
  PLAYER_COPY,
  TRACK_MENU_COPY,
} from '@raven/wren'
import {
  DOWNLOAD_SOURCES,
  DOWNLOAD_STATUSES,
  type DownloadEntry,
} from '@/downloads/downloadEntries'
import { useDownloads } from '@/downloads/downloadStore'
import { queryClient } from '@/queryClient'
import { useWrenAccount } from '@raven/wren-native'
import { WREN_PAGES } from '@raven/wren-native/headless'
import { PHONE_WINDOW } from '@/test/jestSetup'
import {
  AIRBAG,
  LISTENER,
  LISTENER_ACCOUNT,
  LUCKY,
  MIXTAPE,
  OK_COMPUTER,
  OK_COMPUTER_COVERS,
  OK_COMPUTER_PAGE,
  RADIOHEAD,
  musicApi,
} from '@raven/wren-native/testing'
import { pagePathOf } from '@/test/routes'
import { WREN_TREE } from '@/test/wrenTree'

const ROAD_TRIP = { ...MIXTAPE, id: MIXTAPE.id + 10, name: 'Road trip', trackCount: 0, duration: 0 }

const mockApi = {
  ...musicApi(),
  createPlaylist: jest.fn(async (_input: PlaylistInput): Promise<PlaylistDetails> => ({
    playlist: ROAD_TRIP,
    tracks: [],
  })),
  artistPhotoUrl: (): string | null => null,
}
const playTracks = jest.fn<ReturnType<typeof useAudioQueue.getState>['playTracks']>()
const playNext = jest.fn<ReturnType<typeof useAudioQueue.getState>['playNext']>()
const addToQueue = jest.fn<ReturnType<typeof useAudioQueue.getState>['addToQueue']>()
const remove = jest.fn<ReturnType<typeof useDownloads.getState>['remove']>()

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

const ALBUM_URL = pagePathOf({ page: WREN_PAGES.album, id: OK_COMPUTER.id })

const TABLET_WINDOW = { width: 1194, height: 834, scale: 2, fontScale: 1 } as const

const mixtapeRow = TRACK_MENU_COPY.playlistRow({ name: MIXTAPE.name, count: '2 songs' })

// OK Computer's tracks, all downloaded from its page.
const downloadedEntries = () =>
  Object.fromEntries(
    OK_COMPUTER_PAGE.tracks.map((track): [string, DownloadEntry] => [
      downloadKeyOf({ serverId: RAVEN_SERVER.id, id: track.id }),
      {
        mediaId: track.id,
        serverId: RAVEN_SERVER.id,
        kbps: AUDIO_BITRATES.standard,
        bytes: 4_200_000,
        path: `downloads/${RAVEN_SERVER.id}/${track.id}/media.m4a`,
        coverPath: null,
        track,
        album: OK_COMPUTER,
        status: DOWNLOAD_STATUSES.done,
        queueStamp: 1,
      },
    ]),
  )

// Opens Airbag's sheet from its More, then Add to playlist.
const openAddToPlaylist = async () => {
  await fireEvent.press(await screen.findByRole('button', { name: KIT_COPY.more(AIRBAG.title) }))
  await fireEvent.press(await screen.findByRole('button', { name: TRACK_MENU_COPY.addToPlaylist }))
}

describe('Album', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockApi.getMe.mockResolvedValue(LISTENER_ACCOUNT)
    mockApi.listAlbumCovers.mockResolvedValue(OK_COMPUTER_COVERS)
    queryClient.clear()
    useWrenAccount.setState({ session: LISTENER })
    useAudioQueue.setState({ playTracks, playNext, addToQueue })
    useDownloads.setState({ entries: {}, playlists: {}, remove })
    remove.mockResolvedValue(undefined)
  })

  afterEach(() => {
    Dimensions.set({ window: PHONE_WINDOW, screen: PHONE_WINDOW })
  })

  it('lists the tracks under each disc in order, and plays the album from the top', async () => {
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })

    expect(await screen.findByRole('header', { name: OK_COMPUTER.title })).toBeTruthy()
    expect(screen.getByText('1997 · 3 songs · 15 min')).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Disc 1' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Disc 2' })).toBeTruthy()
    expect(
      screen.getAllByRole('button', { name: /^\d\. / }).map((row) => row.props.accessibilityLabel),
    ).toEqual(['1. Airbag', '2. Paranoid Android', '3. Lucky'])

    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.play }))
    expect(playTracks).toHaveBeenCalledWith({
      tracks: OK_COMPUTER_PAGE.tracks,
      source: { kind: QUEUE_SOURCE_KINDS.album, id: OK_COMPUTER.id },
    })
  })

  it('plays from the track pressed, and shuffles the album', async () => {
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await fireEvent.press(await screen.findByRole('button', { name: '2. Paranoid Android' }))
    expect(playTracks).toHaveBeenCalledWith({
      tracks: OK_COMPUTER_PAGE.tracks,
      startAt: 1,
      source: { kind: QUEUE_SOURCE_KINDS.album, id: OK_COMPUTER.id },
    })

    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.shuffle }))
    expect(playTracks).toHaveBeenLastCalledWith({
      tracks: OK_COMPUTER_PAGE.tracks,
      source: { kind: QUEUE_SOURCE_KINDS.album, id: OK_COMPUTER.id },
      isShuffled: true,
    })
  })

  it('opens the artist from their name under the title', async () => {
    const router = await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await fireEvent.press(
      await screen.findByRole('link', { name: ALBUM_COPY.openArtist(RADIOHEAD.name) }),
    )
    expect(await screen.findByRole('header', { name: RADIOHEAD.name })).toBeTruthy()
    expect(router.getPathname()).toBe(pagePathOf({ page: WREN_PAGES.artist, id: RADIOHEAD.id }))
  })

  it("puts a held row's track next or at the end of the queue from its sheet", async () => {
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    const airbag = await screen.findByRole('button', { name: '1. Airbag' })

    await fireEvent(airbag, 'longPress')
    expect(await screen.findByText(`${RADIOHEAD.name} · ${OK_COMPUTER.title}`)).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: TRACK_MENU_COPY.playNext }))
    expect(playNext).toHaveBeenCalledWith([AIRBAG])

    await fireEvent(airbag, 'longPress')
    await fireEvent.press(await screen.findByRole('button', { name: TRACK_MENU_COPY.addToQueue }))
    expect(addToQueue).toHaveBeenCalledWith([AIRBAG])
  })

  it('unlikes a liked song from its sheet, and likes one that is not', async () => {
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await fireEvent(await screen.findByRole('button', { name: '1. Airbag' }), 'longPress')
    await fireEvent.press(await screen.findByRole('button', { name: TRACK_MENU_COPY.unlike }))
    expect(mockApi.setFavourite).toHaveBeenCalledWith({ id: AIRBAG.id, favourite: false })

    await fireEvent(screen.getByRole('button', { name: '3. Lucky' }), 'longPress')
    await fireEvent.press(await screen.findByRole('button', { name: TRACK_MENU_COPY.like }))
    expect(mockApi.setFavourite).toHaveBeenLastCalledWith({ id: LUCKY.id, favourite: true })
  })

  it("goes to a track's artist from its sheet", async () => {
    const router = await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await fireEvent.press(await screen.findByRole('button', { name: KIT_COPY.more(AIRBAG.title) }))
    await fireEvent.press(await screen.findByRole('button', { name: TRACK_MENU_COPY.goToArtist }))
    expect(await screen.findByRole('header', { name: RADIOHEAD.name })).toBeTruthy()
    expect(router.getPathname()).toBe(pagePathOf({ page: WREN_PAGES.artist, id: RADIOHEAD.id }))
  })

  it('adds a track to a playlist, and says so in a toast', async () => {
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await openAddToPlaylist()
    const sheet = await screen.findByLabelText(TRACK_MENU_COPY.pickPlaylist(AIRBAG.title))
    await fireEvent.press(await within(sheet).findByRole('button', { name: mixtapeRow }))

    expect(await screen.findByText(TRACK_MENU_COPY.added(MIXTAPE.name))).toBeTruthy()
    expect(mockApi.appendPlaylistTracks).toHaveBeenCalledWith({
      id: MIXTAPE.id,
      mediaIds: [AIRBAG.id],
    })
  })

  it('shows why adding a track to a playlist was refused', async () => {
    mockApi.appendPlaylistTracks.mockRejectedValueOnce(
      new ApiError({ status: HTTP_STATUSES.conflict, message: 'Playlist is full.' }),
    )
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await openAddToPlaylist()
    const sheet = await screen.findByLabelText(TRACK_MENU_COPY.pickPlaylist(AIRBAG.title))
    await fireEvent.press(await within(sheet).findByRole('button', { name: mixtapeRow }))

    expect(await screen.findByText('Playlist is full.')).toBeTruthy()
    expect(screen.queryByText(TRACK_MENU_COPY.added(MIXTAPE.name))).toBeNull()
  })

  it('makes a new playlist in the sheet and puts the track in it', async () => {
    mockApi.listPlaylists.mockResolvedValueOnce([])
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await openAddToPlaylist()
    expect(await screen.findByText(TRACK_MENU_COPY.noPlaylists)).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: NEW_PLAYLIST_COPY.title }))
    await fireEvent.changeText(await screen.findByLabelText(NEW_PLAYLIST_COPY.name), ROAD_TRIP.name)
    await fireEvent.press(screen.getByRole('button', { name: NEW_PLAYLIST_COPY.create }))

    expect(await screen.findByText(TRACK_MENU_COPY.added(ROAD_TRIP.name))).toBeTruthy()
    expect(mockApi.createPlaylist).toHaveBeenCalledWith({ name: ROAD_TRIP.name })
    expect(mockApi.appendPlaylistTracks).toHaveBeenCalledWith({
      id: ROAD_TRIP.id,
      mediaIds: [AIRBAG.id],
    })
  })

  it("offers only the listener's own playlists, not another account's shared one", async () => {
    const theirs = {
      ...MIXTAPE,
      id: MIXTAPE.id + 1,
      name: 'Their mix',
      isShared: true,
      isOwn: false,
    }
    mockApi.listPlaylists.mockResolvedValueOnce([MIXTAPE, theirs])
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await openAddToPlaylist()
    const sheet = await screen.findByLabelText(TRACK_MENU_COPY.pickPlaylist(AIRBAG.title))
    expect(await within(sheet).findByRole('button', { name: mixtapeRow })).toBeTruthy()
    expect(within(sheet).queryByText(theirs.name)).toBeNull()
  })

  it('likes the album, and queues it', async () => {
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await fireEvent.press(await screen.findByRole('switch', { name: PLAYER_COPY.like }))
    expect(mockApi.setAlbumFavourite).toHaveBeenCalledWith({
      albumId: OK_COMPUTER.id,
      favourite: true,
    })

    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.queue }))
    expect(addToQueue).toHaveBeenCalledWith(OK_COMPUTER_PAGE.tracks)
    expect(await screen.findByText(ALBUM_COPY.queued(OK_COMPUTER.title))).toBeTruthy()
  })

  it('plays the whole album next from its More sheet', async () => {
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await fireEvent.press(await screen.findByRole('button', { name: DETAIL_COPY.more }))
    await fireEvent.press(await screen.findByRole('button', { name: TRACK_MENU_COPY.playNext }))
    expect(playNext).toHaveBeenCalledWith(OK_COMPUTER_PAGE.tracks)
  })

  it('marks each downloaded track, and offers Remove download once the album is all here', async () => {
    useDownloads.setState({ entries: downloadedEntries() })
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    const checks = (await screen.findAllByLabelText(KIT_COPY.downloaded)).filter(
      (check) => check.props.accessibilityRole === undefined,
    )
    expect(checks).toHaveLength(OK_COMPUTER_PAGE.tracks.length)

    await fireEvent.press(screen.getByRole('button', { name: DOWNLOAD_BUTTON_COPY.downloaded }))
    await fireEvent.press(await screen.findByRole('button', { name: DOWNLOAD_BUTTON_COPY.remove }))
    expect(remove).toHaveBeenCalledWith({
      serverId: RAVEN_SERVER.id,
      collection: { kind: DOWNLOAD_SOURCES.album, album: OK_COMPUTER },
    })
  })

  it('gives the owner, and no one else, a button to choose the cover', async () => {
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    expect(await screen.findByRole('header', { name: OK_COMPUTER.title })).toBeTruthy()
    expect(mockApi.getMe).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: ALBUM_COPY.chooseCover })).toBeNull()
  })

  it('lists the covers with their facts, marks the one worn, and sets the one pressed', async () => {
    mockApi.getMe.mockResolvedValue({ ...LISTENER_ACCOUNT, isOwner: true })
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await fireEvent.press(await screen.findByRole('button', { name: ALBUM_COPY.chooseCover }))

    const [folder, front, stickered] = OK_COMPUTER_COVERS.options
    const worn = await screen.findByRole('radio', {
      name: ALBUM_COPY.coverOption({ option: folder!, position: 1 }),
    })
    expect(worn.props.accessibilityState).toEqual(expect.objectContaining({ checked: true }))
    expect(within(worn).getByText(ALBUM_COPY.coverWorn)).toBeTruthy()
    expect(mockApi.listAlbumCovers).toHaveBeenCalledWith(OK_COMPUTER.id)
    const passedOver = screen.getByRole('radio', {
      name: ALBUM_COPY.coverOption({ option: stickered!, position: 3 }),
    })
    expect(within(passedOver).getByText(ALBUM_COPY.coverPassedOver)).toBeTruthy()
    expect(
      screen.getByRole('radio', { name: ALBUM_COPY.coverBest }).props.accessibilityState,
    ).toEqual(expect.objectContaining({ checked: false }))

    await fireEvent.press(
      screen.getByRole('radio', { name: ALBUM_COPY.coverOption({ option: front!, position: 2 }) }),
    )
    await waitFor(() =>
      expect(mockApi.setAlbumCover).toHaveBeenCalledWith({
        albumId: OK_COMPUTER.id,
        key: front!.key,
      }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('radio', { name: ALBUM_COPY.coverBest })).toBeNull(),
    )
  })

  it('goes back to the best automatic cover with null', async () => {
    mockApi.getMe.mockResolvedValue({ ...LISTENER_ACCOUNT, isOwner: true })
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await fireEvent.press(await screen.findByRole('button', { name: ALBUM_COPY.chooseCover }))
    await fireEvent.press(await screen.findByRole('radio', { name: ALBUM_COPY.coverBest }))
    await waitFor(() =>
      expect(mockApi.setAlbumCover).toHaveBeenCalledWith({ albumId: OK_COMPUTER.id, key: null }),
    )
  })

  it('says so when no cover was found', async () => {
    mockApi.getMe.mockResolvedValue({ ...LISTENER_ACCOUNT, isOwner: true })
    mockApi.listAlbumCovers.mockResolvedValue({
      options: [],
      current: null,
      best: null,
      isChosen: false,
    })
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await fireEvent.press(await screen.findByRole('button', { name: ALBUM_COPY.chooseCover }))
    expect(await screen.findByText(ALBUM_COPY.coverEmpty)).toBeTruthy()
  })

  it('says so when the covers cannot be loaded', async () => {
    mockApi.getMe.mockResolvedValue({ ...LISTENER_ACCOUNT, isOwner: true })
    mockApi.listAlbumCovers.mockRejectedValue(new Error('down'))
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    await fireEvent.press(await screen.findByRole('button', { name: ALBUM_COPY.chooseCover }))
    expect(await screen.findByText(ALBUM_COPY.coverFailed)).toBeTruthy()
  })

  it('sets the head beside the tracklist on a tablet', async () => {
    Dimensions.set({ window: TABLET_WINDOW, screen: TABLET_WINDOW })
    await renderRouter(WREN_TREE, { initialUrl: ALBUM_URL })
    expect(await screen.findByRole('header', { name: OK_COMPUTER.title })).toBeTruthy()
    expect(screen.getByRole('link', { name: KIT_COPY.backAlone })).toBeTruthy()
    expect(screen.getByRole('button', { name: DETAIL_COPY.more })).toBeTruthy()
    expect(screen.getByRole('button', { name: '1. Airbag' })).toBeTruthy()
  })

  it('says so when the album is not on the server', async () => {
    await renderRouter(WREN_TREE, {
      initialUrl: pagePathOf({ page: WREN_PAGES.album, id: 'not-a-number' }),
    })
    expect(await screen.findByText(ALBUM_COPY.missing)).toBeTruthy()
    expect(screen.getByRole('button', { name: KIT_COPY.backAlone })).toBeTruthy()
  })
})
