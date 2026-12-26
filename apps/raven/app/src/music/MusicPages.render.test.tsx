import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { HTTP_METHODS, APP_CLIENT_CALLS } from '@raven/core'
import type * as Native from '@raven/native'
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import { Alert } from 'react-native'
import type { HeardRequest } from '@raven/native/testing'

import { APP_ROUTE_PARAMS, ROUTE_TARGETS, hrefOf } from '@/routes'
import { Library } from '@/screens/Library'
import { useActiveServer } from '@/stores/activeServer'
import { answerSheet } from '@/test/actionSheet'
import { NAS } from '@/test/homeServer'
import {
  MIXTAPE,
  MUSIC,
  NEW_PLAYLIST_ID,
  OK_COMPUTER,
  PORTISHEAD,
  RADIOHEAD,
  musicApi,
} from '@/test/musicServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

const mockPush = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.id]: String(MUSIC.id),
}))
// How wide the window stands: an iPad upright unless a test holds a phone.
const WIDTHS = { phone: 390, upright: 750 } as const
const mockWidth = jest.fn<() => number>(() => WIDTHS.upright)
const mockHeard: HeardRequest[] = []
const mockApi = jest.fn(() => musicApi({ hear: (request) => mockHeard.push(request) }))

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams(),
}))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth(), height: 1334, scale: 2, fontScale: 1 }),
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: () => mockApi(),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

describe('a music library', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.restoreAllMocks()
    mockHeard.splice(0)
    mockWidth.mockReturnValue(WIDTHS.upright)
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  it('opens on its albums, with the way to its artists', async () => {
    await renderScreen({ ui: <Library /> })
    expect(await screen.findByText(OK_COMPUTER.title)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Show Artists' })).toBeTruthy()
  })

  it('keeps its pages as pills, the open one filled, with Shuffle beside the name', async () => {
    await renderScreen({ ui: <Library /> })
    await screen.findByText(OK_COMPUTER.title)
    const pills = ['Albums', 'Artists', 'Playlists'].map((name) =>
      screen.getByRole('button', { name: `Show ${name}` }),
    )
    expect(pills.map((pill) => !!pill.props.accessibilityState?.selected)).toEqual([
      true,
      false,
      false,
    ])
    expect(
      within(screen.getByRole('button', { name: `Shuffle ${MUSIC.name}` })).getByText('Shuffle'),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sort: Release Date' })).toBeTruthy()
  })

  it("folds a phone's pages into one picker, and keeps its sort and its order a button each", async () => {
    mockWidth.mockReturnValue(WIDTHS.phone)
    const offered = answerSheet({ answer: 'Artists' })
    await renderScreen({ ui: <Library /> })
    await screen.findByText(OK_COMPUTER.title)
    expect(screen.queryByRole('button', { name: 'Show Artists' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Sort: Release Date' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Descending/ })).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: 'Section: Albums' }))
    expect(offered).toEqual([['✓ Albums', 'Artists', 'Playlists', 'Cancel']])
    expect(await screen.findByText(RADIOHEAD.name)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Section: Artists' })).toBeTruthy()
  })

  it('lists its artists by name, each opening their page, and goes back to the albums', async () => {
    await renderScreen({ ui: <Library /> })
    await fireEvent.press(await screen.findByRole('button', { name: 'Show Artists' }))
    expect(await screen.findByText(RADIOHEAD.name)).toBeTruthy()
    expect(screen.getByText(PORTISHEAD.name)).toBeTruthy()
    expect(screen.getByText('2 albums · 1 track')).toBeTruthy()
    expect(screen.getByText('Music, 2 artists')).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: RADIOHEAD.name }))
    expect(mockPush).toHaveBeenCalledWith(
      hrefOf({ kind: ROUTE_TARGETS.artist, artistId: RADIOHEAD.id }),
    )

    await fireEvent.press(screen.getByRole('button', { name: 'Show Albums' }))
    expect(await screen.findByText(OK_COMPUTER.title)).toBeTruthy()
  })

  it("lists the account's playlists, each opening its page", async () => {
    await renderScreen({ ui: <Library /> })
    await fireEvent.press(await screen.findByRole('button', { name: 'Show Playlists' }))
    expect(await screen.findByText(MIXTAPE.name)).toBeTruthy()
    expect(screen.getByText('3 tracks · 15 min')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Show Albums' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Show Artists' })).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: MIXTAPE.name }))
    expect(mockPush).toHaveBeenCalledWith(
      hrefOf({ kind: ROUTE_TARGETS.playlist, playlistId: MIXTAPE.id }),
    )
  })

  it('makes a playlist named in the system prompt, and opens it', async () => {
    jest.spyOn(Alert, 'prompt').mockImplementation((_title, _message, buttons) => {
      if (Array.isArray(buttons)) buttons[1]?.onPress?.('Road trip')
    })
    const client = createScreenClient()
    await renderScreen({ ui: <Library />, client })
    await fireEvent.press(await screen.findByRole('button', { name: 'Show Playlists' }))
    await fireEvent.press(await screen.findByRole('button', { name: 'New playlist' }))
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith(
        hrefOf({ kind: ROUTE_TARGETS.playlist, playlistId: NEW_PLAYLIST_ID }),
      ),
    )
    expect(mockHeard.filter(({ method }) => method !== HTTP_METHODS.get)).toEqual([
      {
        method: HTTP_METHODS.post,
        path: APP_CLIENT_CALLS.createPlaylist.path,
        body: { name: 'Road trip' },
      },
    ])
    await untilIdle(client)
  })
})
