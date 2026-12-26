import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  type AlbumSummary,
  APP_CLIENT_CALLS,
  HTTP_METHODS,
  MUSIC_LINK_COPY,
  MUSIC_SORT_LABELS,
  MUSIC_SORTS,
} from '@raven/core'
import type * as Native from '@raven/native'
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import { type HeardRequest, pathWithId } from '@raven/native/testing'

import { CARD_MENU_COPY } from '@/cardMenu/menuOptions'
import { APP_ROUTE_PARAMS, ROUTE_TARGETS, hrefOf } from '@/routes'
import { answerSheetShown } from '@/test/actionSheet'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { Artist } from '@/screens/Artist'
import { useActiveServer } from '@/stores/activeServer'
import { heldAnswer } from '@/test/heldAnswer'
import { NAS } from '@/test/homeServer'
import { OK_COMPUTER, RADIOHEAD, RADIOHEAD_PAGE, musicApi } from '@/test/musicServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.id]: String(RADIOHEAD.id),
}))
const mockHeard: HeardRequest[] = []
type MockServer = { writes: () => Promise<void>; reads: Record<string, unknown> }

const mockServer: MockServer = { writes: async () => undefined, reads: {} }
const mockApi = jest.fn(() =>
  musicApi({
    hear: (request) => mockHeard.push(request),
    writes: () => mockServer.writes(),
    reads: () => mockServer.reads,
  }),
)

const mockPush = jest.fn()

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams(),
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

// The client this test's screen reads through.
const shown = { client: createScreenClient() }

const KID_A: AlbumSummary = {
  ...OK_COMPUTER,
  id: 8,
  title: 'Kid A',
  sortTitle: 'Kid A',
  releaseDate: '2000-10-02',
  year: 2000,
  addedAt: '2026-02-01T12:00:00',
}
const THE_BENDS: AlbumSummary = {
  ...OK_COMPUTER,
  id: 9,
  title: 'The Bends',
  sortTitle: 'Bends',
  releaseDate: '1995-03-13',
  year: 1995,
  addedAt: '2026-03-01T12:00:00',
}
const ROMEO: AlbumSummary = {
  ...OK_COMPUTER,
  id: 10,
  title: 'Romeo + Juliet',
  sortTitle: 'Romeo + Juliet',
  year: 1996,
  addedAt: '2026-01-15T12:00:00',
}
const HELP: AlbumSummary = {
  ...OK_COMPUTER,
  id: 11,
  title: 'Help',
  sortTitle: 'Help',
  year: 1995,
  addedAt: '2026-04-01T12:00:00',
}
const ALBUM_TITLES = [OK_COMPUTER, KID_A, THE_BENDS, ROMEO, HELP].map(({ title }) => title)

// The artist's page as the server no longer orders it for the screen: the screen sorts it itself.
const ARTIST_PATH = pathWithId({ path: APP_CLIENT_CALLS.getArtist.path, id: RADIOHEAD.id })

const DISCOGRAPHY = {
  [ARTIST_PATH]: {
    ...RADIOHEAD_PAGE,
    albums: [OK_COMPUTER, THE_BENDS, KID_A],
    appearsOn: [HELP, ROMEO],
  },
}

// The album cards on screen by their titles, in the order they stand.
const albumTitles = (): string[] =>
  screen
    .getAllByRole('button')
    .map((card) => card.props.accessibilityLabel)
    .filter((label) => ALBUM_TITLES.includes(label))

const renderDiscography = async () => {
  mockServer.reads = DISCOGRAPHY
  shown.client = createScreenClient()
  await renderScreen({ ui: <Artist />, client: shown.client })
  await screen.findByRole('button', { name: KID_A.title })
  await fireEvent.press(screen.getByRole('button', { name: /Appears on/ }))
  await screen.findByRole('button', { name: ROMEO.title })
}

describe('Artist', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockHeard.splice(0)
    mockServer.reads = {}
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  afterEach(async () => {
    await untilIdle(shown.client)
  })

  it('shows their albums, and marks the artist a favourite before the server answers', async () => {
    const { answer, release } = heldAnswer()
    mockServer.writes = () => answer
    shown.client = createScreenClient()
    await renderScreen({ ui: <Artist />, client: shown.client })
    expect(await screen.findByText(OK_COMPUTER.title)).toBeTruthy()
    const favourite = screen.getByRole('button', { name: 'Favourite' })
    // The toolbar's mark is its heart alone: no words, though it is still said as Favourite.
    expect(within(favourite).queryAllByText(/./)).toEqual([])

    await fireEvent.press(favourite)
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Favourite' }).props.accessibilityState,
      ).toMatchObject({ selected: true }),
    )
    expect(mockHeard.filter(({ method }) => method !== HTTP_METHODS.get)).toEqual([
      {
        method: HTTP_METHODS.put,
        path: pathWithId({ path: APP_CLIENT_CALLS.setArtistFavourite.path, id: RADIOHEAD.id }),
        body: { favourite: true },
      },
    ])
    release()
  })

  it("opens a held album card's facts beside its favourite, and goes to the album", async () => {
    const sheets = answerSheetShown({ answer: MUSIC_LINK_COPY.goToAlbum })
    shown.client = createScreenClient()
    await renderScreen({ ui: <Artist />, client: shown.client })
    await fireEvent(
      await screen.findByRole('button', { name: OK_COMPUTER.title }),
      NATIVE_EVENTS.longPress,
    )
    await waitFor(() => expect(sheets).toHaveLength(1))
    expect(sheets[0]?.options).toEqual([
      CARD_MENU_COPY.addFavourite,
      MUSIC_LINK_COPY.goToAlbum,
      MUSIC_LINK_COPY.goToArtist,
      'Cancel',
    ])
    expect(sheets[0]?.message ?? '').toContain('Released: 1997')
    expect(mockPush).toHaveBeenCalledWith(
      hrefOf({ kind: ROUTE_TARGETS.album, albumId: OK_COMPUTER.id }),
    )
  })

  it('opens with the albums and the albums they appear on latest released first', async () => {
    await renderDiscography()
    expect(albumTitles()).toEqual([
      KID_A.title,
      OK_COMPUTER.title,
      THE_BENDS.title,
      ROMEO.title,
      HELP.title,
    ])
    expect(
      screen.getByRole('button', { name: `Sort: ${MUSIC_SORT_LABELS[MUSIC_SORTS.release]}` }),
    ).toBeTruthy()
    expect(
      within(screen.getByRole('button', { name: KID_A.title })).getByText(/Oct 2, 2000$/),
    ).toBeTruthy()
  })

  it('turns both runs the other way from the direction button', async () => {
    await renderDiscography()
    await fireEvent.press(screen.getByRole('button', { name: 'Order: Descending. Reverse it' }))
    expect(screen.getByRole('button', { name: 'Order: Ascending. Reverse it' })).toBeTruthy()
    expect(albumTitles()).toEqual([
      THE_BENDS.title,
      OK_COMPUTER.title,
      KID_A.title,
      HELP.title,
      ROMEO.title,
    ])
  })

  it('sorts both runs again by the sort chosen, each card under the date it is sorted by', async () => {
    const sheets = answerSheetShown({ answer: MUSIC_SORT_LABELS[MUSIC_SORTS.added] })
    await renderDiscography()
    await fireEvent.press(
      screen.getByRole('button', { name: `Sort: ${MUSIC_SORT_LABELS[MUSIC_SORTS.release]}` }),
    )
    expect(sheets[0]?.options).toEqual([...Object.values(MUSIC_SORT_LABELS), 'Cancel'])
    expect(
      await screen.findByRole('button', { name: `Sort: ${MUSIC_SORT_LABELS[MUSIC_SORTS.added]}` }),
    ).toBeTruthy()
    expect(albumTitles()).toEqual([
      THE_BENDS.title,
      KID_A.title,
      OK_COMPUTER.title,
      HELP.title,
      ROMEO.title,
    ])
    expect(
      within(screen.getByRole('button', { name: KID_A.title })).getByText(/Feb 1, 2026$/),
    ).toBeTruthy()
    // The server is asked for the artist once: the sort is the screen's own.
    expect(mockHeard.filter(({ path }) => path === ARTIST_PATH)).toHaveLength(1)
  })

  it('has no direction to turn while the albums are dealt randomly', async () => {
    answerSheetShown({ answer: MUSIC_SORT_LABELS[MUSIC_SORTS.random] })
    await renderDiscography()
    await fireEvent.press(
      screen.getByRole('button', { name: `Sort: ${MUSIC_SORT_LABELS[MUSIC_SORTS.release]}` }),
    )
    expect(
      await screen.findByRole('button', { name: `Sort: ${MUSIC_SORT_LABELS[MUSIC_SORTS.random]}` }),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Order: / })).toBeNull()
    expect(albumTitles().toSorted()).toEqual(ALBUM_TITLES.toSorted())
  })
})
