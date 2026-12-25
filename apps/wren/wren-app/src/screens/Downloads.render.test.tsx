import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { AUDIO_BITRATES, QUEUE_SOURCE_KINDS, formatBytes } from '@raven/core'
import type * as NativeTest from '@/test/nativeWithFakeDisk'
import { RAVEN_SERVER, downloadKeyOf } from '@raven/native/headless'
import { useAudioQueue } from '@raven/ui/headless'
import {
  countsLineOf,
  DOWNLOAD_BUTTON_COPY,
  DOWNLOAD_COPY,
  DOWNLOAD_QUEUE_COPY,
  factsLineOf,
  KIT_COPY,
  LIBRARY_PAGE_COPY,
  LIBRARY_SEGMENTS,
  OFFLINE_COPY,
  PLAYER_COPY,
} from '@raven/wren'
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library'

import {
  DOWNLOAD_OUTCOMES,
  DOWNLOAD_SOURCES,
  DOWNLOAD_STATUSES,
  type DownloadEntry,
} from '@/downloads/downloadEntries'
import { useDownloadProgress } from '@/downloads/downloadProgress'
import { useDownloads } from '@/downloads/downloadStore'
import { queryClient } from '@/queryClient'
import { useWrenAccount } from '@raven/wren-native'
import { WREN_PAGES, WREN_ROUTES, collectionPathOf } from '@raven/wren-native/headless'
import { DEFAULT_WREN_PREFS, useWrenPrefs } from '@/stores/wrenPrefs'
import {
  AIRBAG,
  LISTENER,
  MIXTAPE,
  OK_COMPUTER,
  OK_COMPUTER_PAGE,
  PARANOID,
  musicApi,
} from '@raven/wren-native/testing'
import { pagePathOf } from '@/test/routes'
import { WREN_TREE } from '@/test/wrenTree'

const mockApi = musicApi()
const playTracks = jest.fn<ReturnType<typeof useAudioQueue.getState>['playTracks']>()
const downloadTracks = jest.fn<ReturnType<typeof useDownloads.getState>['downloadTracks']>()
const remove = jest.fn<ReturnType<typeof useDownloads.getState>['remove']>()
const removeAll = jest.fn<ReturnType<typeof useDownloads.getState>['removeAll']>()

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

type EntryForProps = { track: typeof AIRBAG; album: typeof OK_COMPUTER | null }

const keyOf = (id: number) => downloadKeyOf({ serverId: RAVEN_SERVER.id, id })

const entryFor = ({ track, album }: EntryForProps): DownloadEntry => ({
  mediaId: track.id,
  serverId: RAVEN_SERVER.id,
  kbps: AUDIO_BITRATES.standard,
  bytes: 4_200_000,
  path: `downloads/${RAVEN_SERVER.id}/${track.id}/media.m4a`,
  coverPath: `downloads/${RAVEN_SERVER.id}/${track.id}/cover.jpg`,
  track,
  album,
  status: DOWNLOAD_STATUSES.done,
  queueStamp: 1,
})

// The parts of an entry that say which track it is.
const onlyTrack = (track: typeof AIRBAG) => ({ mediaId: track.id, track })

// OK Computer's first two tracks downloaded from its page, and Airbag again in the Mixtape.
const DOWNLOADED = {
  entries: {
    [keyOf(AIRBAG.id)]: entryFor({ track: AIRBAG, album: OK_COMPUTER }),
    [keyOf(PARANOID.id)]: entryFor({ track: PARANOID, album: OK_COMPUTER }),
  },
  playlists: {
    [keyOf(MIXTAPE.id)]: { serverId: RAVEN_SERVER.id, playlist: MIXTAPE, mediaIds: [AIRBAG.id] },
  },
}

describe('Downloads', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    queryClient.clear()
    useWrenAccount.setState({ session: LISTENER })
    useWrenPrefs.setState(DEFAULT_WREN_PREFS)
    useAudioQueue.setState({ playTracks })
    downloadTracks.mockResolvedValue({ kind: DOWNLOAD_OUTCOMES.queued })
    remove.mockResolvedValue(undefined)
    removeAll.mockResolvedValue(undefined)
    mockApi.getAlbum.mockResolvedValue(OK_COMPUTER_PAGE)
    useDownloadProgress.setState({ readings: {} })
    useDownloads.setState({ entries: {}, playlists: {}, downloadTracks, remove, removeAll })
  })

  it("downloads an album from its page, and says the storage limit's refusal", async () => {
    await renderRouter(WREN_TREE, {
      initialUrl: pagePathOf({ page: WREN_PAGES.album, id: OK_COMPUTER.id }),
    })
    await fireEvent.press(await screen.findByRole('button', { name: 'Download' }))
    expect(downloadTracks).toHaveBeenCalledWith({
      serverId: RAVEN_SERVER.id,
      tracks: OK_COMPUTER_PAGE.tracks,
      collection: { kind: DOWNLOAD_SOURCES.album, album: OK_COMPUTER },
    })

    downloadTracks.mockResolvedValue({ kind: DOWNLOAD_OUTCOMES.full, limitGb: 2 })
    await fireEvent.press(screen.getByRole('button', { name: 'Download' }))
    expect(await screen.findByText(DOWNLOAD_COPY.full(2))).toBeTruthy()
  })

  it("says how far an album has come, and removes it once it's all downloaded", async () => {
    useDownloads.setState({
      entries: {
        ...DOWNLOADED.entries,
        [keyOf(OK_COMPUTER_PAGE.tracks[2]?.id ?? 0)]: {
          ...entryFor({ track: OK_COMPUTER_PAGE.tracks[2] ?? AIRBAG, album: OK_COMPUTER }),
          status: DOWNLOAD_STATUSES.downloading,
        },
      },
    })
    await renderRouter(WREN_TREE, {
      initialUrl: pagePathOf({ page: WREN_PAGES.album, id: OK_COMPUTER.id }),
    })
    const downloading = await screen.findByRole('button', { name: 'Downloading 2 of 3' })
    expect(downloading).toBeTruthy()

    useDownloads.setState({
      entries: Object.fromEntries(
        OK_COMPUTER_PAGE.tracks.map((track) => [
          keyOf(track.id),
          entryFor({ track, album: OK_COMPUTER }),
        ]),
      ),
    })
    await fireEvent.press(
      await screen.findByRole('button', { name: DOWNLOAD_BUTTON_COPY.downloaded }),
    )
    await fireEvent.press(await screen.findByRole('button', { name: DOWNLOAD_BUTTON_COPY.remove }))
    expect(remove).toHaveBeenCalledWith({
      serverId: RAVEN_SERVER.id,
      collection: { kind: DOWNLOAD_SOURCES.album, album: OK_COMPUTER },
    })
  })

  it("lists what is downloaded under Library's Downloads and shuffles it, with the server out of reach", async () => {
    mockApi.listLibraries.mockRejectedValue(new Error("raven can't be reached."))
    useDownloads.setState(DOWNLOADED)
    await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.library })
    await fireEvent.press(
      await screen.findByRole('button', {
        name: KIT_COPY.labelled({
          label: LIBRARY_PAGE_COPY.downloads,
          value: factsLineOf([countsLineOf({ albums: 1, playlists: 1 }), formatBytes(8_400_000)]),
        }),
      }),
    )
    expect(await screen.findByText(LIBRARY_PAGE_COPY.onThisDevice)).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.shuffle }))
    expect(playTracks).toHaveBeenCalledWith({ tracks: [AIRBAG, PARANOID], isShuffled: true })

    expect(playTracks).toHaveBeenCalledTimes(1)
  })

  it.each([
    {
      page: WREN_PAGES.album,
      id: OK_COMPUTER.id,
      title: OK_COMPUTER.title,
      tracks: [AIRBAG, PARANOID],
      kind: QUEUE_SOURCE_KINDS.album,
    },
    {
      page: WREN_PAGES.playlist,
      id: MIXTAPE.id,
      title: MIXTAPE.name,
      tracks: [AIRBAG],
      kind: QUEUE_SOURCE_KINDS.playlist,
    },
  ])(
    "opens $title's page from its row, playing nothing, with the server out of reach",
    async ({ page, id, title, tracks, kind }) => {
      mockApi.getAlbum.mockRejectedValue(new Error("raven can't be reached."))
      mockApi.getPlaylist.mockRejectedValue(new Error("raven can't be reached."))
      useDownloads.setState(DOWNLOADED)
      const router = await renderRouter(WREN_TREE, {
        initialUrl: collectionPathOf(LIBRARY_SEGMENTS.downloads),
      })
      await fireEvent.press(await screen.findByRole('button', { name: title }))
      expect(router.getPathname()).toBe(pagePathOf({ page, id }))
      expect(await screen.findByRole('header', { name: title })).toBeTruthy()
      expect(playTracks).not.toHaveBeenCalled()

      await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.play }))
      expect(playTracks).toHaveBeenCalledWith({ tracks, source: { kind, id } })
    },
  )

  it('lists every song on its way with how far it has come, opened from the album', async () => {
    const [, , third] = OK_COMPUTER_PAGE.tracks
    if (third === undefined) throw new Error('OK Computer has three songs')
    const waiting = { ...entryFor({ track: PARANOID, album: OK_COMPUTER }), bytes: 0 }
    useDownloads.setState({
      entries: {
        [keyOf(AIRBAG.id)]: {
          ...waiting,
          ...onlyTrack(AIRBAG),
          status: DOWNLOAD_STATUSES.downloading,
        },
        [keyOf(PARANOID.id)]: { ...waiting, status: DOWNLOAD_STATUSES.queued },
        [keyOf(third.id)]: { ...waiting, ...onlyTrack(third), status: DOWNLOAD_STATUSES.failed },
      },
    })
    useDownloadProgress.setState({
      readings: {
        [keyOf(AIRBAG.id)]: { bytes: 42, total: 100 },
        [keyOf(PARANOID.id)]: { bytes: 0, total: 100 },
      },
    })
    await renderRouter(WREN_TREE, {
      initialUrl: pagePathOf({ page: WREN_PAGES.album, id: OK_COMPUTER.id }),
    })
    await fireEvent.press(await screen.findByRole('button', { name: 'Downloading 0 of 3' }))
    expect(await screen.findByRole('header', { name: 'Downloading 0 of 2' })).toBeTruthy()
    expect(screen.getByText('42 B of 200 B')).toBeTruthy()
    const saidOf = (label: string, value: string) => KIT_COPY.labelled({ label, value })
    expect(screen.getByRole('button', { name: saidOf(AIRBAG.title, '42%') })).toBeTruthy()
    expect(
      screen.getByRole('button', { name: saidOf(PARANOID.title, DOWNLOAD_QUEUE_COPY.waiting) }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: saidOf(third.title, DOWNLOAD_QUEUE_COPY.failed) }),
    ).toBeTruthy()

    await act(async () =>
      useDownloadProgress.setState({ readings: { [keyOf(AIRBAG.id)]: { bytes: 77, total: 100 } } }),
    )
    expect(screen.getByRole('button', { name: saidOf(AIRBAG.title, '77%') })).toBeTruthy()
  })

  it("offers the downloads from Home when the server can't be reached, and opens on them", async () => {
    mockApi.listLibraries.mockRejectedValue(new Error("raven can't be reached."))
    useDownloads.setState(DOWNLOADED)
    const router = await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.home })
    await fireEvent.press(await screen.findByRole('button', { name: OFFLINE_COPY.playDownloads }))
    expect(await screen.findByRole('button', { name: OK_COMPUTER.title })).toBeTruthy()
    expect(screen.getByRole('header', { name: LIBRARY_PAGE_COPY.downloads })).toBeTruthy()
    expect(router.getPathname()).toBe(collectionPathOf(LIBRARY_SEGMENTS.downloads))
  })

  it('says when nothing is downloaded', async () => {
    await renderRouter(WREN_TREE, { initialUrl: collectionPathOf(LIBRARY_SEGMENTS.downloads) })
    expect(await screen.findByRole('header', { name: LIBRARY_PAGE_COPY.noDownloads })).toBeTruthy()
    expect(screen.getByText(LIBRARY_PAGE_COPY.noDownloadsHint)).toBeTruthy()
  })
})
