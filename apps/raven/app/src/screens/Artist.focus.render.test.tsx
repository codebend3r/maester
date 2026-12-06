import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { type AlbumSummary, APP_CLIENT_CALLS, MUSIC_SORT_LABELS, MUSIC_SORTS } from '@raven/core'
import type * as Native from '@raven/native'
import { pathWithId } from '@raven/native/testing'
import { fireEvent, screen, within } from '@testing-library/react-native'

import { ALBUMS_SORT_COPY } from '@/music/copy'
import { APP_ROUTE_PARAMS } from '@/routes'
import { Artist } from '@/screens/Artist'
import { useActiveServer } from '@/stores/activeServer'
import { NAS } from '@/test/homeServer'
import { OK_COMPUTER, RADIOHEAD, RADIOHEAD_PAGE, musicApi } from '@/test/musicServer'
import type * as NavigationFocus from '@/test/navigationFocus'
import { resetTestScreen } from '@/test/navigationFocus'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

const KID_A: AlbumSummary = {
  ...OK_COMPUTER,
  id: 8,
  title: 'Kid A',
  sortTitle: 'Kid A',
  releaseDate: '2000-10-02',
  year: 2000,
  addedAt: '2025-02-01T12:00:00',
}

const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.id]: String(RADIOHEAD.id),
}))
const mockReads = {
  [pathWithId({ path: APP_CLIENT_CALLS.getArtist.path, id: RADIOHEAD.id })]: {
    ...RADIOHEAD_PAGE,
    albums: [OK_COMPUTER, KID_A],
  },
}
const mockApi = jest.fn(() => musicApi({ reads: () => mockReads }))

// The layouts pick their variant once, as they load, so the TV is set before anything does.
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const platform = jest.requireActual<{ default: object }>(
    'react-native/Libraries/Utilities/Platform',
  )
  Object.defineProperty(platform.default, 'isTV', { get: () => true })
  return platform
})
jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams(),
}))
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)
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

// A host element on screen, as the queries hand it back.
type ScreenNode = ReturnType<typeof screen.getByRole>

// The nearest focus guide holding `node` that hands the remote coming into it on (`autoFocus`), or null.
const guideAround = (node: ScreenNode | null): ScreenNode | null => {
  if (node === null) return null
  return node.props.autoFocus === true ? node : guideAround(node.parent)
}

const ALBUM_TITLES = new Set([OK_COMPUTER.title, KID_A.title])

// The album cards on screen by their titles, in the order they stand.
const albumTitles = (): string[] =>
  screen
    .getAllByRole('button')
    .map((card) => card.props.accessibilityLabel)
    .filter((label) => ALBUM_TITLES.has(label))

const sortNamed = (sort: keyof typeof MUSIC_SORT_LABELS) =>
  `${ALBUMS_SORT_COPY.sort}: ${MUSIC_SORT_LABELS[sort]}`

// The client this test's screen reads through.
const shown = { client: createScreenClient() }

// The TV's list waits for the height left under the header, which jest never lays out.
const layOut = async () => {
  await screen.findByRole('header', { name: RADIOHEAD.name })
  const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 1920, height: 800 } } }
  // One at a time: each event is an act() of its own, and they may not overlap.
  await screen.container
    .queryAll((node) => typeof node.props.onLayout === 'function')
    .reduce<Promise<void>>(async (before, node) => {
      await before
      await fireEvent(node, NATIVE_EVENTS.layout, layout)
    }, Promise.resolve())
}

const renderArtist = async () => {
  shown.client = createScreenClient()
  await renderScreen({ ui: <Artist />, client: shown.client })
  await layOut()
  await screen.findByRole('button', { name: KID_A.title })
}

// Picks a sort from the TV's list of them, as the remote's press on its row does.
const chooseSort = async (sort: keyof typeof MUSIC_SORT_LABELS) => {
  await fireEvent.press(screen.getByRole('button', { name: /^Sort: / }))
  await fireEvent.press(
    within(screen.getByLabelText(ALBUMS_SORT_COPY.sort)).getByRole('button', {
      name: MUSIC_SORT_LABELS[sort],
    }),
  )
  await screen.findByRole('button', { name: sortNamed(sort) })
}

describe('Artist on a TV', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    resetTestScreen()
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  afterEach(async () => {
    await untilIdle(shown.client)
  })

  it('stands the sort and its direction in the band the remote reaches Favourite in', async () => {
    await renderArtist()
    const band = guideAround(screen.getByRole('button', { name: 'Favourite' }))
    expect(band).not.toBeNull()
    expect(guideAround(screen.getByRole('button', { name: sortNamed(MUSIC_SORTS.release) }))).toBe(
      band,
    )
    expect(
      guideAround(screen.getByRole('button', { name: ALBUMS_SORT_COPY.reverse('Descending') })),
    ).toBe(band)
    expect(albumTitles()).toEqual([KID_A.title, OK_COMPUTER.title])
  })

  it('sorts the albums again by the sort the remote picks, and turns them from its direction', async () => {
    await renderArtist()
    await chooseSort(MUSIC_SORTS.added)
    expect(albumTitles()).toEqual([OK_COMPUTER.title, KID_A.title])

    await fireEvent.press(
      screen.getByRole('button', { name: ALBUMS_SORT_COPY.reverse('Descending') }),
    )
    expect(albumTitles()).toEqual([KID_A.title, OK_COMPUTER.title])
  })

  it('has no direction to turn while the albums are dealt randomly', async () => {
    await renderArtist()
    await chooseSort(MUSIC_SORTS.random)
    expect(screen.queryByRole('button', { name: /^Order: / })).toBeNull()
  })
})
