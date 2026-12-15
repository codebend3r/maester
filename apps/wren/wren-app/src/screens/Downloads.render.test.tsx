import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { AUDIO_BITRATES, QUEUE_SOURCE_KINDS, formatBytes } from '@raven/core'
import type * as NativeTest from '@/test/nativeWithFakeDisk'
import { RAVEN_SERVER, downloadKeyOf } from '@raven/native/headless'
import { useAudioQueue } from '@raven/ui/headless'
import {
  countsLineOf,
  DOWNLOAD_BUTTON_COPY,
  DOWNLOAD_COPY,
  factsLineOf,
  KIT_COPY,
  LIBRARY_PAGE_COPY,
  LIBRARY_SEGMENTS,
  OFFLINE_COPY,
  PLAYER_COPY,
} from '@raven/wren'
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library'

import {
  DOWNLOAD_OUTCOMES,
  DOWNLOAD_SOURCES,
  DOWNLOAD_STATUSES,
  type DownloadEntry,
} from '@/downloads/downloadEntries'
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
    expect(downloading.props.accessibilityState).toEqual({ disabled: true })
    await fireEvent.press(downloading)
    expect(downloadTracks).not.toHaveBeenCalled()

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

  it("lists what is downloaded under Library's Downloads and plays it, with the server out of reach", async () => {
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

    await fireEvent.press(await screen.findByRole('button', { name: OK_COMPUTER.title }))
    expect(playTracks).toHaveBeenCalledWith({
      tracks: [AIRBAG, PARANOID],
      source: { kind: QUEUE_SOURCE_KINDS.album, id: OK_COMPUTER.id },
    })
    await fireEvent.press(screen.getByRole('button', { name: MIXTAPE.name }))
    expect(playTracks).toHaveBeenLastCalledWith({
      tracks: [AIRBAG],
      source: { kind: QUEUE_SOURCE_KINDS.playlist, id: MIXTAPE.id },
    })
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
