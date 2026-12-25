import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { artistNames } from '@raven/core'
import type * as NativeTest from '@/test/nativeWithFakeDisk'
import { useAudioQueue } from '@raven/ui/headless'
import { RAVEN_SERVER, downloadKeyOf } from '@raven/native/headless'
import {
  DOWNLOAD_BUTTON_COPY,
  DOWNLOAD_QUEUE_COPY,
  COVER_FACT_LABELS,
  COVER_MENU_COPY,
  KIT_COPY,
  LIBRARY_SEGMENTS,
  TRACK_MENU_COPY,
} from '@raven/wren'
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library'

import {
  DOWNLOAD_OUTCOMES,
  DOWNLOAD_SOURCES,
  DOWNLOAD_STATUSES,
  type DownloadEntry,
} from '@/downloads/downloadEntries'
import { useDownloads } from '@/downloads/downloadStore'
import { entryAt } from '@/test/downloadEntry'
import { queryClient } from '@/queryClient'
import { useWrenAccount } from '@raven/wren-native'
import { WREN_PAGES, WREN_ROUTES, collectionPathOf } from '@raven/wren-native/headless'
import {
  AIRBAG,
  LISTENER,
  OK_COMPUTER,
  OK_COMPUTER_PAGE,
  RADIOHEAD,
  musicApi,
} from '@raven/wren-native/testing'
import { pagePathOf } from '@/test/routes'
import { WREN_TREE } from '@/test/wrenTree'
import { HELD_COVER_TEST_ID } from '@/ui/HeldArt'

const mockApi = musicApi()

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => true,
  hideAsync: async () => {},
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof NativeTest>('@/test/nativeWithFakeDisk').nativeWithFakeDisk(),
  // jest has no NetInfo native module to ask; the device is on Wi-Fi.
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

// OK Computer's tile on Albums: its title, its artists, then the year it came out.
const ALBUM_TILE = KIT_COPY.labelled({
  label: KIT_COPY.labelled({ label: OK_COMPUTER.title, value: artistNames(OK_COMPUTER) }),
  value: String(OK_COMPUTER.year),
})

const MINI_PLAYER = `Now Playing: ${AIRBAG.title}, ${artistNames(AIRBAG)}`

// The screen reader's long press, as VoiceOver and TalkBack send it.
const SCREEN_READER_HOLD = { nativeEvent: { actionName: 'longpress' } }

const albumTile = async () => (await screen.findAllByRole('button', { name: ALBUM_TILE })).at(-1)!

type FactProps = { label: string; value: string }

const expectFact = ({ label, value }: FactProps) =>
  expect(screen.getByLabelText(KIT_COPY.labelled({ label, value }))).toBeTruthy()

describe('the menu a held cover opens', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    queryClient.clear()
    useWrenAccount.setState({ session: LISTENER })
    useAudioQueue.getState().clear()
  })

  it("opens from an album tile's cover in place of the album, and goes to its artist", async () => {
    const router = await renderRouter(WREN_TREE, {
      initialUrl: collectionPathOf(LIBRARY_SEGMENTS.albums),
    })

    await fireEvent(within(await albumTile()).getByTestId(HELD_COVER_TEST_ID), 'longPress')

    expect(await screen.findByRole('header', { name: OK_COMPUTER.title })).toBeTruthy()
    expect(router.getPathname()).toBe(collectionPathOf(LIBRARY_SEGMENTS.albums))
    expectFact({ label: COVER_FACT_LABELS.released, value: '1997' })
    expectFact({ label: COVER_FACT_LABELS.tracks, value: '3' })
    expect(
      await screen.findByLabelText(
        KIT_COPY.labelled({ label: COVER_FACT_LABELS.format, value: 'FLAC · 16-bit / 44.1 kHz' }),
      ),
    ).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: TRACK_MENU_COPY.goToArtist }))
    expect(await screen.findByRole('header', { name: RADIOHEAD.name })).toBeTruthy()
    expect(router.getPathname()).toBe(pagePathOf({ page: WREN_PAGES.artist, id: RADIOHEAD.id }))
  })

  it('downloads a held album, says how far it has come, and removes it once it is whole', async () => {
    const downloadTracks = jest.fn(useDownloads.getState().downloadTracks)
    downloadTracks.mockResolvedValue({ kind: DOWNLOAD_OUTCOMES.queued })
    const remove = jest.fn(useDownloads.getState().remove)
    remove.mockResolvedValue(undefined)
    useDownloads.setState({ entries: {}, playlists: {}, downloadTracks, remove })
    const router = await renderRouter(WREN_TREE, {
      initialUrl: collectionPathOf(LIBRARY_SEGMENTS.albums),
    })
    await fireEvent(within(await albumTile()).getByTestId(HELD_COVER_TEST_ID), 'longPress')

    const tile = await screen.findByRole('button', { name: /^Download, /, disabled: false })
    await fireEvent.press(tile)
    const { tracks } = OK_COMPUTER_PAGE
    const collection = { kind: DOWNLOAD_SOURCES.album, album: OK_COMPUTER }
    expect(downloadTracks).toHaveBeenCalledWith({
      serverId: RAVEN_SERVER.id,
      tracks,
      collection,
    })

    const entriesAt = (status: DownloadEntry['status']) =>
      Object.fromEntries(
        tracks.map((track) => [
          downloadKeyOf({ serverId: RAVEN_SERVER.id, id: track.id }),
          {
            ...entryAt({ id: track.id, status }),
            serverId: RAVEN_SERVER.id,
            track,
            album: OK_COMPUTER,
          },
        ]),
      )
    await act(async () =>
      useDownloads.setState({ entries: entriesAt(DOWNLOAD_STATUSES.downloading) }),
    )
    const counted = { done: 0, total: tracks.length }
    expect(screen.getByText(DOWNLOAD_BUTTON_COPY.progress(counted))).toBeTruthy()
    expect(screen.getByText(DOWNLOAD_QUEUE_COPY.percent(0))).toBeTruthy()

    await act(async () => useDownloads.setState({ entries: entriesAt(DOWNLOAD_STATUSES.done) }))
    await fireEvent.press(screen.getByRole('button', { name: DOWNLOAD_BUTTON_COPY.remove }))
    expect(remove).toHaveBeenCalledWith({ serverId: RAVEN_SERVER.id, collection })

    await act(async () =>
      useDownloads.setState({ entries: entriesAt(DOWNLOAD_STATUSES.downloading) }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: DOWNLOAD_BUTTON_COPY.downloading(counted) }),
    )
    expect(router.getPathname()).toBe(collectionPathOf(LIBRARY_SEGMENTS.downloads))
    await act(async () => useDownloads.setState({ entries: {} }))
  })

  it('opens the album still on a short tap on its cover', async () => {
    const router = await renderRouter(WREN_TREE, {
      initialUrl: collectionPathOf(LIBRARY_SEGMENTS.albums),
    })

    await fireEvent.press(within(await albumTile()).getByTestId(HELD_COVER_TEST_ID))

    expect(router.getPathname()).toBe(pagePathOf({ page: WREN_PAGES.album, id: OK_COMPUTER.id }))
  })

  it("offers the album's menu to the screen reader as the tile's long press", async () => {
    await renderRouter(WREN_TREE, { initialUrl: collectionPathOf(LIBRARY_SEGMENTS.albums) })
    const tile = await albumTile()

    expect(tile.props.accessibilityHint).toBe(COVER_MENU_COPY.holdHint)
    await fireEvent(tile, 'accessibilityAction', SCREEN_READER_HOLD)

    expect(await screen.findByRole('button', { name: TRACK_MENU_COPY.goToAlbum })).toBeTruthy()
  })

  it("opens from a song row's art about the song, while holding the rest of the row opens its menu", async () => {
    await renderRouter(WREN_TREE, { initialUrl: collectionPathOf(LIBRARY_SEGMENTS.favourites) })
    const row = await screen.findByRole('button', { name: AIRBAG.title })

    await fireEvent(within(row).getByTestId(HELD_COVER_TEST_ID), 'longPress')

    expect(
      await screen.findByLabelText(
        KIT_COPY.labelled({ label: COVER_FACT_LABELS.album, value: OK_COMPUTER.title }),
      ),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: TRACK_MENU_COPY.playNext })).toBeNull()
    expect(useAudioQueue.getState().queue.items).toHaveLength(0)
  })

  it("opens from the mini player's cover about the playing song, and goes to its album", async () => {
    const router = await renderRouter(WREN_TREE, { initialUrl: '/' })
    await act(async () => useAudioQueue.getState().playTracks({ tracks: [AIRBAG] }))
    const bar = await screen.findByRole('button', { name: MINI_PLAYER })

    await fireEvent(within(bar).getByTestId(HELD_COVER_TEST_ID), 'longPress')

    expect(await screen.findByRole('header', { name: AIRBAG.title })).toBeTruthy()
    expectFact({ label: COVER_FACT_LABELS.album, value: OK_COMPUTER.title })
    expectFact({ label: COVER_FACT_LABELS.format, value: 'FLAC · 16-bit / 44.1 kHz · 900 kbps' })
    await fireEvent.press(screen.getByRole('button', { name: TRACK_MENU_COPY.goToAlbum }))
    expect(router.getPathname()).toBe(pagePathOf({ page: WREN_PAGES.album, id: OK_COMPUTER.id }))
  })

  it("opens from Now Playing's cover, held by a finger or the screen reader", async () => {
    useAudioQueue.getState().playTracks({ tracks: [AIRBAG] })
    await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.nowPlaying })
    const cover = await screen.findByRole('image', { name: COVER_MENU_COPY.cover(AIRBAG.title) })

    await fireEvent(cover, 'accessibilityAction', SCREEN_READER_HOLD)

    expect(await screen.findByRole('button', { name: TRACK_MENU_COPY.goToArtist })).toBeTruthy()
  })
})
