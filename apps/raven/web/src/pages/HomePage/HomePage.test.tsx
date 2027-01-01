import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  type AlbumShelf,
  type Hero,
  type Home,
  type HomeSearch,
  type HomeRow,
  type HomeShelf,
  type Library,
  type PersonMatch,
  type PosterEntry,
  HOME_ROW_TYPES,
  HOME_SHELF_TYPES,
  SHELF_ORDERS,
  mediaLabel,
} from '@raven/core'
import { Link, useLocation } from 'react-router-dom'
import { SiteSearch } from '@/components/SiteSearch/SiteSearch'
import { api } from '@/lib/api'
import { POSTER_SIZES } from '@/lib/posters'
import { HomePage } from '@/pages/HomePage/HomePage'
import { accountDataFor } from '@/lib/accountData'
import { fakeAccount, readyConfig } from '@/test/authClient'
import { MELEYS_ID, pin } from '@/test/servers'
import {
  itemSummary,
  library,
  matchedMovie,
  mediaItem,
  personMatch,
  showEntry,
} from '@/test/fixtures'
import { album, musicLibrary } from '@/test/music'
import { fakeBinge } from '@/test/fakeBinge'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'
import { EPISODE_TWO, SEASON_ONE_CARD, SEVERANCE } from '@/test/tv'
import { asDesktop, downloadsMain } from '@/test/desktop'
import { moveOnScreen, startOnScreen } from '@/test/viewport'
import { useShelfOrders } from '@/stores/shelfOrders'

const LIBRARIES = [
  library({ id: 2, name: 'Films', settings: { ...library().settings, kind: 'movies' } }),
  library({ id: 3, name: 'Series', settings: { ...library().settings, kind: 'shows' } }),
  library({ id: 5, name: 'Clips', settings: { ...library().settings, kind: 'other' } }),
]

// A music library, whose row is its albums.
const RECORDS = musicLibrary({ id: 6, name: 'Records' })

const shelf = (name: string) => screen.getByRole('region', { name })

type ShelfOfProps = { home: Home; libraryId: number }

// A library's shelf as the server would answer it, an empty one for a library the fixture names none for.
const shelfOf = ({ home, libraryId }: ShelfOfProps): HomeShelf =>
  home.shelves.find((each) => each.libraryId === libraryId) ?? {
    libraryId,
    type: HOME_SHELF_TYPES.media,
    media: [],
  }

type RowOfProps = ShelfOfProps & { albums: readonly AlbumShelf[] }

// A library's row: its albums where the fixture gives it some, else its shelf.
const rowOf = ({ home, albums, libraryId }: RowOfProps): HomeRow => {
  const shelved = albums.find((each) => each.libraryId === libraryId)
  if (shelved === undefined) return shelfOf({ home, libraryId })
  return { libraryId, type: HOME_ROW_TYPES.albums, albums: shelved.albums }
}

const AddressProbe = () => {
  const { pathname, search } = useLocation()
  return <output aria-label="Current address">{`${pathname}${search}`}</output>
}

// An element's words as a screen reader hears them, leaving out what is hidden from it (a phone's See all).
const spokenText = (element: Element): string =>
  [...element.childNodes]
    .map((node) => {
      if (!(node instanceof Element)) return node.textContent ?? ''
      return node.getAttribute('aria-hidden') === 'true' ? '' : spokenText(node)
    })
    .join('')

describe('HomePage', () => {
  const spies = {
    inProgress: spyOn(api, 'getHomeInProgress'),
    row: spyOn(api, 'getHomeRow'),
    hero: spyOn(api, 'getHero'),
    libraries: spyOn(api, 'listLibraries'),
    search: spyOn(api, 'searchHome'),
    people: spyOn(api, 'searchPeople'),
    item: spyOn(api, 'getItem'),
  }

  let fake = fakeBinge()

  beforeEach(() => {
    spies.hero.mockImplementation(async () => [])
    fake.restore()
    fake = fakeBinge()
  })

  type ServeHomeProps = {
    home: Home
    // What a shelf turned to Newly released answers; the same as `home` unless a test turns one.
    released?: Home
    albums?: readonly AlbumShelf[]
    releasedAlbums?: readonly AlbumShelf[]
  }

  // Answers home's reads from `Home`-shaped fixtures: what is in progress, and each library's shelf by its id and order.
  const serveHome = ({
    home,
    released = home,
    albums = [],
    releasedAlbums = albums,
  }: ServeHomeProps) => {
    spies.inProgress.mockImplementation(async () => home.inProgress)
    spies.row.mockImplementation(async ({ libraryId, order }) => {
      const isReleased = order === SHELF_ORDERS.released
      return rowOf({
        home: isReleased ? released : home,
        albums: isReleased ? releasedAlbums : albums,
        libraryId,
      })
    })
  }

  type OpenProps = ServeHomeProps & { libraries?: Library[] }

  const open = ({ libraries = LIBRARIES, ...served }: OpenProps) => {
    serveHome(served)
    spies.libraries.mockImplementation(async () => libraries)
    renderWithProviders({ ui: <HomePage /> })
  }

  // Every read of a library's shelf, in turn: its library and its order.
  const shelfReads = () => spies.row.mock.calls.map(([read]) => read)

  // How long a row may take to be read: each is drawn, then seen, then asked for, and a busy runner draws slowly.
  const ROWS_READ_MS = 4_000

  /**
   * Waits for every row's shelf, since a row draws its heading while its cards are on their way.
   * The hero stands in until the libraries are read, so with it gone every row is drawn.
   */
  const shelvesRead = () =>
    waitFor(
      () => {
        // Counted, not matched, so a miss is cheap to report on each of the many tries.
        expect(screen.queryAllByText(/^Gathering (the newest titles|your libraries)$/).length).toBe(
          0,
        )
      },
      { timeout: ROWS_READ_MS },
    )

  afterEach(() => {
    cleanup()
    useShelfOrders.setState({ orders: {} })
    startOnScreen(true)
    spies.inProgress.mockReset()
    spies.row.mockReset()
    spies.libraries.mockReset()
    spies.search.mockReset()
    spies.people.mockReset()
    spies.hero.mockReset()
    spies.item.mockReset()
    fake.restore()
  })

  it('stands in for its shelves while home is read, hiding the stand-ins from a screen reader', async () => {
    spies.inProgress.mockImplementation(() => held<PosterEntry[]>().promise)
    spies.row.mockImplementation(() => held<HomeRow>().promise)
    spies.libraries.mockImplementation(async () => LIBRARIES)
    renderWithProviders({ ui: <HomePage /> })
    expect(await screen.findByText('Gathering your libraries')).toBeInTheDocument()
    expect(screen.queryAllByRole('listitem')).toEqual([])
  })

  it('stands in for the hero while its titles are read, apart from the shelves', async () => {
    spies.hero.mockImplementation(() => held<Hero>().promise)
    open({ home: { inProgress: [], shelves: [] } })
    expect(await screen.findByText('Gathering the newest titles')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Gathering your libraries')).toBeNull())
  })

  it('shows no Back on a first visit, and steps back once the app has been browsed', async () => {
    // No library, so no row's heading links anywhere either.
    open({ home: { inProgress: [], shelves: [] }, libraries: [] })
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    // Home is the top of the app, so with nothing behind it there is no fallback link either.
    expect(screen.queryAllByRole('link')).toEqual([])
    cleanup()
    renderWithProviders({ ui: <HomePage />, route: '/', behind: ['/libraries'] })
    expect(await screen.findByRole('button', { name: 'Back' })).toBeInTheDocument()
    expect(screen.queryAllByRole('link')).toEqual([])
  })

  it("shows a music library's row as its albums, one cover each, in the order the server gives", async () => {
    open({
      home: {
        inProgress: [],
        shelves: [{ libraryId: 6, type: 'media', media: [mediaItem({ id: 8, title: 'Clip' })] }],
      },
      albums: [
        {
          libraryId: 6,
          albums: [
            album({ id: 3, title: 'The Works', artists: [{ id: 1, name: 'Queen' }] }),
            album({ id: 4, title: 'Stage One', artists: [{ id: 2, name: 'Sean Paul' }] }),
          ],
        },
      ],
      libraries: [RECORDS],
    })
    await waitFor(() =>
      expect(within(shelf('Records')).getByRole('link', { name: 'The Works' })).toBeTruthy(),
    )
    const row = shelf('Records')
    expect(within(row).getAllByRole('listitem')).toHaveLength(2)
    expect(within(row).queryByText('Clip')).toBeNull()
    expect(within(row).getByRole('link', { name: 'Sean Paul' })).toHaveAttribute(
      'href',
      '/artists/2',
    )
  })

  it("shows each album's card the date its row is in order of: when it was added, then when it came out", async () => {
    const albums = [
      {
        libraryId: 6,
        albums: [
          album({
            id: 3,
            title: 'LULU',
            releaseDate: '2020-12-18',
            addedAt: new Date(2026, 6, 3, 12).toISOString(),
          }),
        ],
      },
    ]
    open({ home: { inProgress: [], shelves: [] }, albums, libraries: [RECORDS] })
    expect(await screen.findByText('Jul 3, 2026')).toBeInTheDocument()
    expect(within(shelf('Records')).getByText('Jul 3, 2026')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'Records: Recently added. Show newly released' }),
    )
    expect(await within(shelf('Records')).findByText('Dec 18, 2020')).toBeInTheDocument()
    expect(within(shelf('Records')).queryByText('Jul 3, 2026')).toBeNull()
    expect(spies.row).toHaveBeenLastCalledWith({
      libraryId: 6,
      order: SHELF_ORDERS.released,
    })
  })

  it("opens each library's row on what it gained last, and turns one to its newest releases", async () => {
    const added = matchedMovie({ id: 21, item: itemSummary({ id: 31, title: 'Added Last' }) })
    const newest = matchedMovie({ id: 22, item: itemSummary({ id: 32, title: 'Out Last' }) })
    open({
      home: {
        inProgress: [],
        shelves: [{ libraryId: 2, type: HOME_SHELF_TYPES.media, media: [added] }],
      },
      released: {
        inProgress: [],
        shelves: [{ libraryId: 2, type: HOME_SHELF_TYPES.media, media: [newest] }],
      },
    })
    // The row draws its toggle anew once its shelf is read, so the one to press is that one.
    await shelvesRead()
    const toggle = screen.getByRole('button', {
      name: 'Films: Recently added. Show newly released',
    })
    expect(toggle).toHaveTextContent('Recently added')
    expect(
      within(shelf('Films')).getAllByRole('link', { name: /Added Last/ })[0],
    ).toBeInTheDocument()
    // Nothing is turned yet, so the newest releases are never asked for.
    expect(spies.row).not.toHaveBeenCalledWith({ libraryId: 2, order: SHELF_ORDERS.released })

    await userEvent.click(toggle)
    expect(
      (await within(shelf('Films')).findAllByRole('link', { name: /Out Last/ }))[0],
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Films: Newly released. Show recently added' }),
    ).toHaveTextContent('Newly released')
    expect(useShelfOrders.getState().orders).toEqual({ 2: SHELF_ORDERS.released })
  })

  it("asks for no row's shelf until the row nears the screen, then reads that row's alone", async () => {
    startOnScreen(false)
    open({
      home: {
        inProgress: [],
        shelves: [{ libraryId: 2, type: HOME_SHELF_TYPES.media, media: [matchedMovie()] }],
      },
    })
    const films = await screen.findByRole('region', { name: 'Films' })
    await waitFor(() => expect(spies.inProgress).toHaveBeenCalled())
    expect(screen.getByRole('region', { name: 'Clips' })).toBeInTheDocument()
    expect(spies.row).not.toHaveBeenCalled()

    const row = films.parentElement
    if (row === null) throw new Error('No row around the Films shelf')
    moveOnScreen({ target: row, isOnScreen: true })
    // The row's stand-in gives way to its shelf, so the shelf is looked up again on each try.
    await waitFor(() =>
      expect(within(shelf('Films')).getByRole('link', { name: 'Busboys' })).toBeInTheDocument(),
    )
    expect(shelfReads()).toEqual([{ libraryId: 2, order: SHELF_ORDERS.added }])
  })

  it('asks again for the turned shelf alone, in the order it is turned to', async () => {
    open({
      home: {
        inProgress: [],
        shelves: [
          { libraryId: 2, type: HOME_SHELF_TYPES.media, media: [matchedMovie()] },
          {
            libraryId: 5,
            type: HOME_SHELF_TYPES.media,
            media: [mediaItem({ id: 8, title: 'Clip' })],
          },
        ],
      },
      released: {
        inProgress: [],
        shelves: [
          {
            libraryId: 5,
            type: HOME_SHELF_TYPES.media,
            media: [mediaItem({ id: 9, title: 'New Clip' })],
          },
        ],
      },
    })
    await shelvesRead()
    await userEvent.click(
      screen.getByRole('button', { name: 'Clips: Recently added. Show newly released' }),
    )
    expect(
      await within(shelf('Clips')).findByRole('link', { name: 'New Clip' }),
    ).toBeInTheDocument()
    expect(shelfReads().filter(({ order }) => order === SHELF_ORDERS.released)).toEqual([
      { libraryId: 5, order: SHELF_ORDERS.released },
    ])
    expect(within(shelf('Films')).getByRole('link', { name: 'Busboys' })).toBeInTheDocument()
  })

  it('puts what is in progress first, then a row for each pinned library', async () => {
    open({
      home: {
        inProgress: [{ media: EPISODE_TWO, poster: SEASON_ONE_CARD }],
        shelves: [
          { libraryId: 2, type: 'media', media: [matchedMovie()] },
          { libraryId: 3, type: 'shows', shows: [showEntry()] },
          { libraryId: 5, type: 'media', media: [mediaItem({ id: 8, title: 'Clip' })] },
        ],
      },
    })
    await shelvesRead()
    expect(screen.getAllByRole('heading', { level: 2 }).map(spokenText)).toEqual([
      'Continue watching',
      'Films',
      'Series',
      'Clips',
    ])
    expect(
      within(shelf('Continue watching')).getByRole('link', {
        name: `Play ${mediaLabel(EPISODE_TWO)}`,
      }),
    ).toHaveAttribute('href', '/watch/13')
    expect(shelf('Continue watching').querySelector('img')?.getAttribute('src')).toContain(
      '/api/media/13/thumbnail',
    )
    expect(
      within(shelf('Continue watching')).getByRole('link', { name: mediaLabel(EPISODE_TWO) }),
    ).toHaveAttribute('href', '/episodes/7?library=2')
    expect(within(shelf('Films')).getByRole('link', { name: 'Films' })).toHaveAttribute(
      'href',
      '/libraries/2',
    )
  })

  it('leads with the hero the server chose, ahead of what is in progress', async () => {
    const pictured = matchedMovie({
      item: itemSummary({ backdropVersion: 'b1' }),
    })
    const chosen: Hero = [
      { libraryId: 2, type: 'media', media: pictured, line: 'A line from the server.' },
    ]
    spies.hero.mockImplementation(async () => chosen)
    open({
      home: {
        inProgress: [{ media: EPISODE_TWO, poster: SEASON_ONE_CARD }],
        shelves: [
          { libraryId: 2, type: 'media', media: [pictured] },
          { libraryId: 3, type: 'shows', shows: [showEntry()] },
        ],
      },
    })
    const hero = await screen.findByRole('region', { name: 'Featured' })
    expect(within(hero).getByText('Featured in Films')).toBeInTheDocument()
    expect(within(hero).getByText('A line from the server.')).toBeInTheDocument()
    await shelvesRead()
    // Every unlocked library has its row, one with nothing new in it too.
    expect(screen.getAllByRole('heading', { level: 2 }).map(spokenText)).toEqual([
      'Busboys',
      'Continue watching',
      'Films',
      'Series',
      'Clips',
    ])
  })

  it('puts binge shows above the hero, in the desktop app too', async () => {
    fake.restore()
    fake = fakeBinge({ ids: [SEVERANCE.id], hasSeenTip: true })
    spies.item.mockImplementation(async () => SEVERANCE)
    spies.hero.mockImplementation(async () => [
      {
        libraryId: 2,
        type: 'media',
        media: matchedMovie({ item: itemSummary({ backdropVersion: 'b1' }) }),
        line: 'Featured film.',
      },
    ])
    open({ home: { inProgress: [], shelves: [] } })
    const binge = await screen.findByRole('region', { name: 'Binge' })
    await screen.findByRole('region', { name: 'Featured' })
    await shelvesRead()
    expect(screen.getAllByRole('heading', { level: 2 }).map(spokenText)).toEqual([
      'Busboys',
      'Films',
      'Series',
      'Clips',
    ])
    expect(within(binge).getByRole('link', { name: /Severance/ })).toHaveAttribute(
      'href',
      '/shows/4',
    )
    cleanup()
    asDesktop(downloadsMain())
    open({ home: { inProgress: [], shelves: [] } })
    await screen.findByRole('region', { name: 'Featured' })
    expect(await screen.findByRole('region', { name: 'Binge' })).toBeInTheDocument()
  })

  it('leaves the hero out when the server chose nothing', async () => {
    open({
      home: { inProgress: [], shelves: [{ libraryId: 2, type: 'media', media: [matchedMovie()] }] },
    })
    await shelvesRead()
    expect(screen.queryByRole('region', { name: 'Featured' })).toBeNull()
  })

  it("lays each library's row out as the library does: posters, shows, frame grabs", async () => {
    open({
      home: {
        inProgress: [],
        shelves: [
          { libraryId: 2, type: 'media', media: [matchedMovie()] },
          { libraryId: 3, type: 'shows', shows: [showEntry()] },
          { libraryId: 5, type: 'media', media: [mediaItem({ id: 8, title: 'Clip' })] },
        ],
      },
    })
    await shelvesRead()
    expect(within(shelf('Films')).getByRole('link', { name: 'Busboys' })).toHaveAttribute(
      'href',
      '/movies/40?library=2',
    )
    expect(within(shelf('Series')).getByRole('link', { name: 'Severance' })).toHaveAttribute(
      'href',
      '/shows/4',
    )
    expect(within(shelf('Clips')).getByRole('link', { name: 'Clip' })).toHaveAttribute(
      'href',
      '/watch/8',
    )
  })

  it("scores every row by Metacritic, else TMDB, whatever each library's own source", async () => {
    const metascore = { source: 'metacritic', kind: 'critic', value: 7.4, votes: null } as const
    const tmdb = { source: 'tmdb', kind: 'audience', value: 8.2, votes: 1200 } as const
    open({
      home: {
        inProgress: [],
        shelves: [
          { libraryId: 2, type: 'media', media: [matchedMovie()] },
          {
            libraryId: 3,
            type: 'shows',
            shows: [
              showEntry({
                show: itemSummary({
                  id: 4,
                  type: 'show',
                  title: 'Severance',
                  ratings: [tmdb, metascore],
                }),
              }),
            ],
          },
          {
            libraryId: 5,
            type: 'media',
            media: [
              mediaItem({
                id: 8,
                title: 'Clip',
                match: 'matched',
                item: itemSummary({ id: 41, title: 'Clip', ratings: [metascore] }),
              }),
            ],
          },
        ],
      },
    })
    await shelvesRead()
    expect(within(shelf('Films')).getByText(/^TMDB: /)).toBeInTheDocument()
    expect(within(shelf('Series')).getByText(/^Metacritic: 74/)).toBeInTheDocument()
    expect(within(shelf('Series')).queryByText(/^TMDB: /)).toBeNull()
    expect(within(shelf('Clips')).getByText(/^Metacritic: 74/)).toBeInTheDocument()
  })

  it('sizes every poster as its row or tile lays it out', async () => {
    open({
      home: {
        inProgress: [{ media: EPISODE_TWO, poster: SEASON_ONE_CARD }],
        shelves: [
          { libraryId: 2, type: 'media', media: [matchedMovie()] },
          { libraryId: 3, type: 'shows', shows: [showEntry()] },
        ],
      },
    })
    await shelvesRead()
    const posters = ['Films', 'Series'].map((name) => shelf(name).querySelector('img'))
    expect(posters.map((poster) => poster?.getAttribute('sizes'))).toEqual([
      POSTER_SIZES.row,
      POSTER_SIZES.row,
    ])
    expect(posters.map((poster) => poster?.getAttribute('srcset')?.split(', ').length)).toEqual([
      4, 4,
    ])
  })

  it('shows the first nine videos in progress, and links to a page of every one', async () => {
    const watching = Array.from({ length: 10 }, (_, index) => ({
      media: mediaItem({ id: 100 + index, title: `Halfway ${index}`, position: 60 }),
      poster: null,
    }))
    open({ home: { inProgress: watching, shelves: [] } })
    await screen.findByRole('heading', { name: 'Continue watching' })
    const section = shelf('Continue watching')
    expect(within(section).getAllByRole('listitem')).toHaveLength(9)

    const seeAll = within(section).getByRole('link', { name: /^See all 10/ })
    expect(seeAll).toHaveAttribute('href', '/continue-watching')
    expect(seeAll.textContent).toBe('See all 10')
  })

  it('marks nine tiles capped, so two across drop the ninth, and links to all nine', async () => {
    const watching = Array.from({ length: 9 }, (_, index) => ({
      media: mediaItem({ id: 100 + index, title: `Halfway ${index}`, position: 60 }),
      poster: null,
    }))
    open({ home: { inProgress: watching, shelves: [] } })
    await screen.findByRole('heading', { name: 'Continue watching' })
    const section = shelf('Continue watching')
    expect(within(section).getByRole('list')).toHaveClass('capped')
    expect(within(section).getByRole('link', { name: /^See all 9/ })).toBeInTheDocument()
  })

  it('has no See all link when every video in progress already shows', async () => {
    const watching = Array.from({ length: 8 }, (_, index) => ({
      media: mediaItem({ id: 100 + index, title: `Halfway ${index}`, position: 60 }),
      poster: null,
    }))
    open({ home: { inProgress: watching, shelves: [] } })
    await screen.findByRole('heading', { name: 'Continue watching' })
    expect(screen.queryByRole('link', { name: /See all/ })).toBeNull()
  })

  it('leaves the row out when nothing is in progress', async () => {
    open({
      home: { inProgress: [], shelves: [{ libraryId: 2, type: 'media', media: [matchedMovie()] }] },
    })
    await shelvesRead()
    expect(screen.queryByRole('heading', { name: 'Continue watching' })).toBeNull()
  })

  it('says when a pinned library has nothing in it yet', async () => {
    open({ home: { inProgress: [], shelves: [{ libraryId: 5, type: 'media', media: [] }] } })
    await screen.findByRole('heading', { name: 'Clips' })
    expect(within(shelf('Clips')).getByText('Nothing here yet.')).toBeInTheDocument()
  })

  it('explains how to fill it when no library has a row and nothing is in progress', async () => {
    open({ home: { inProgress: [], shelves: [] }, libraries: [] })
    expect(await screen.findByText(/Pin a library/)).toBeInTheDocument()
  })

  it("tells a member the owner's pins fill it, since a member pins nothing", async () => {
    serveHome({ home: { inProgress: [], shelves: [] } })
    spies.libraries.mockImplementation(async () => [])
    renderWithProviders({ ui: <HomePage />, account: fakeAccount({ isOwner: false }) })
    expect(await screen.findByText(/libraries the owner pins/)).toBeInTheDocument()
    expect(screen.queryByText(/Pin a library/)).toBeNull()
  })

  // The box is the shell's, over every page; home shows what it finds.
  describe('searching every library', () => {
    const HOME: Home = {
      inProgress: [{ media: EPISODE_TWO, poster: SEASON_ONE_CARD }],
      shelves: [{ libraryId: 5, type: 'media', media: [mediaItem({ id: 8, title: 'Clip' })] }],
    }
    const FOUND: HomeSearch = [
      { libraryId: 2, type: 'media', media: [matchedMovie()] },
      { libraryId: 3, type: 'shows', shows: [showEntry()] },
    ]

    type ServeProps = { route?: string; found?: HomeSearch; people?: PersonMatch[] }

    const serve = ({ route = '/', found = FOUND, people = [] }: ServeProps = {}) => {
      serveHome({ home: HOME })
      spies.libraries.mockImplementation(async () => LIBRARIES)
      spies.search.mockImplementation(async () => found)
      spies.people.mockImplementation(async () => people)
      renderWithProviders({
        ui: (
          <>
            <Link to="/">Back home</Link>
            <AddressProbe />
            <SiteSearch />
            <HomePage />
          </>
        ),
        route,
      })
    }

    const searchbox = () => screen.getByRole('combobox', { name: 'Search every library' })

    it('searches on Enter, never on each keystroke, showing what it found in place of the rows', async () => {
      serve()
      await screen.findByRole('heading', { name: 'Continue watching' })
      await userEvent.type(searchbox(), 'bus{Enter}')
      await screen.findByRole('heading', { name: 'Films' })
      expect(spies.search.mock.calls).toEqual([['bus']])
      expect(screen.getAllByRole('heading', { level: 2 }).map(spokenText)).toEqual([
        'Films',
        'Series',
      ])
      expect(within(shelf('Films')).getByRole('link', { name: 'Busboys' })).toHaveAttribute(
        'href',
        '/movies/40?library=2',
      )
    })

    it('lists what no library holds under the results, each opening where it is requested', async () => {
      const upcoming = spyOn(api, 'searchUpcoming').mockImplementation(async () => ({
        titles: [
          {
            type: 'movie',
            tmdbId: '558449',
            title: 'Gladiator III',
            released: '2027-11-19',
            poster: '/g3.jpg',
            ratings: [],
            libraryItemId: null,
          },
          {
            type: 'movie',
            tmdbId: '98',
            title: 'Gladiator',
            released: '2000-05-04',
            poster: '/g1.jpg',
            ratings: [],
            libraryItemId: 40,
          },
        ],
      }))
      try {
        serve({ route: '/?q=bus' })
        await screen.findByRole('heading', { name: 'Not available' })
        expect(screen.getAllByRole('heading', { level: 2 }).map(spokenText)).toEqual([
          'Films',
          'Series',
          'Not available',
        ])
        expect(screen.getByRole('link', { name: 'Gladiator III' })).toHaveAttribute(
          'href',
          '/coming-soon/movie/558449',
        )
        expect(screen.queryByRole('link', { name: 'Gladiator' })).toBeNull()
        expect(upcoming).toHaveBeenCalledWith('bus')
      } finally {
        upcoming.mockRestore()
      }
    })

    it('opens a library on the search, so it lists every match there', async () => {
      serve({ route: '/?q=bus' })
      await screen.findByRole('heading', { name: 'Films' })
      expect(within(shelf('Films')).getByRole('link', { name: 'Films' })).toHaveAttribute(
        'href',
        '/libraries/2?q=bus',
      )
    })

    it('opens on the search the address carries, and writes a new one into it on Enter', async () => {
      serve({ route: '/?q=bus' })
      expect(searchbox()).toHaveValue('bus')
      await screen.findByRole('heading', { name: 'Films' })
      expect(spies.search.mock.calls).toEqual([['bus']])
      await userEvent.clear(searchbox())
      await userEvent.type(searchbox(), 'sev{Enter}')
      await waitFor(() => expect(spies.search.mock.calls.at(-1)).toEqual(['sev']))
      await waitFor(() =>
        expect(screen.getByLabelText('Current address')).toHaveTextContent(/^\/\?q=sev$/),
      )
    })

    it('lists the people whose names match under the libraries, then a shelf for each kind of work', async () => {
      serve({ route: '/?q=keanu', people: [personMatch()] })
      await screen.findByRole('heading', { name: 'People' })
      expect(spies.people.mock.calls).toEqual([['keanu']])
      expect(screen.getAllByRole('heading', { level: 2 }).map(spokenText)).toEqual([
        'Films',
        'Series',
        'People',
        'Starring Keanu Reeves',
        'Produced by Keanu Reeves',
      ])
      expect(within(shelf('People')).getByRole('link', { name: /Keanu Reeves/ })).toHaveAttribute(
        'href',
        '/people/1?credits=acting',
      )
      const starring = shelf('Starring Keanu Reeves')
      expect(within(starring).getByText('11 titles')).toBeInTheDocument()
      expect(within(starring).getByRole('link', { name: 'Starring Keanu Reeves' })).toHaveAttribute(
        'href',
        '/people/1?credits=acting',
      )
      expect(within(starring).getByRole('link', { name: /The Matrix/ })).toHaveAttribute(
        'href',
        '/movies/81',
      )
    })

    it('never says nothing matches when only a person does', async () => {
      serve({ route: '/?q=keanu', found: [], people: [personMatch()] })
      expect(await screen.findByRole('heading', { name: 'People' })).toBeInTheDocument()
      expect(screen.queryByText(/^Nothing in any library matches/)).toBeNull()
    })

    it('says when nothing matches', async () => {
      serve({ route: '/?q=zzz', found: [] })
      expect(await screen.findByText('Nothing in any library matches "zzz".')).toBeInTheDocument()
    })

    it('says nothing matches only once the server says so, not while the last search stands in', async () => {
      serve({ route: '/?q=zzz', found: [] })
      expect(await screen.findByText('Nothing in any library matches "zzz".')).toBeInTheDocument()

      const later = held<HomeSearch>()
      spies.search.mockImplementation(() => later.promise)
      await userEvent.type(searchbox(), 'q{Enter}')
      await waitFor(() => expect(spies.search.mock.calls.at(-1)).toEqual(['zzzq']))
      expect(screen.queryByText(/^Nothing in any library matches/)).not.toBeInTheDocument()

      await act(async () => later.answer([]))
      expect(await screen.findByText('Nothing in any library matches "zzzq".')).toBeInTheDocument()
    })

    it('puts the rows back when the search is cleared, or the link home is followed', async () => {
      serve({ route: '/?q=bus' })
      await screen.findByRole('heading', { name: 'Films' })
      await userEvent.clear(searchbox())
      expect(await screen.findByRole('heading', { name: 'Continue watching' })).toBeInTheDocument()

      await userEvent.type(searchbox(), 'bus{Enter}')
      /**
       * The cached results show a render before the deferred query writes the
       * address, so waiting on them alone lets that write land outside act().
       */
      await waitFor(() =>
        expect(screen.getByLabelText('Current address')).toHaveTextContent(/^\/\?q=bus$/),
      )
      expect(screen.getByRole('heading', { name: 'Films' })).toBeInTheDocument()
      await act(async () => {
        await userEvent.click(screen.getByRole('link', { name: 'Back home' }))
      })
      await waitFor(() =>
        expect(screen.getByLabelText('Current address')).toHaveTextContent(/^\/$/),
      )
      await waitFor(() => expect(searchbox()).toHaveValue(''))
      expect(await screen.findByRole('heading', { name: 'Continue watching' })).toBeInTheDocument()
    })
  })

  describe("with the account's pins", () => {
    const accountPins = spyOn(accountDataFor(readyConfig), 'listPins')
    const accountServers = spyOn(accountDataFor(readyConfig), 'listServers')
    const SHELVES: Home = {
      inProgress: [],
      shelves: [
        {
          libraryId: 2,
          type: HOME_SHELF_TYPES.media,
          media: [mediaItem({ id: 8, title: 'Heat' })],
        },
        {
          libraryId: 5,
          type: HOME_SHELF_TYPES.media,
          media: [mediaItem({ id: 9, title: 'Clip' })],
        },
      ],
    }

    beforeEach(() => {
      accountServers.mockImplementation(async () => [])
      serveHome({ home: SHELVES })
      spies.libraries.mockImplementation(async () => LIBRARIES)
    })

    afterEach(() => {
      accountPins.mockReset()
      accountServers.mockReset()
    })

    afterAll(() => {
      accountPins.mockRestore()
      accountServers.mockRestore()
    })

    it('shows the rows of the libraries pinned on this server alone', async () => {
      accountPins.mockImplementation(async () => [
        pin({ libraryId: 2 }),
        pin({ serverId: MELEYS_ID, libraryId: 5 }),
      ])
      renderWithProviders({ ui: <HomePage />, account: fakeAccount() })
      await waitFor(() => {
        expect(shelf('Films')).toBeInTheDocument()
        expect(screen.queryByRole('region', { name: 'Clips' })).toBeNull()
      })
    })

    it("leaves out the owner's pin on a library this server does not list for the viewer", async () => {
      accountPins.mockImplementation(async () => [pin({ libraryId: 7 }), pin({ libraryId: 2 })])
      renderWithProviders({ ui: <HomePage />, account: fakeAccount({ isOwner: false }) })
      await waitFor(() => {
        expect(shelf('Films')).toBeInTheDocument()
        expect(screen.queryByRole('region', { name: 'Clips' })).toBeNull()
      })
    })

    it('shows every row while the owner pinned only libraries the viewer may not see', async () => {
      accountPins.mockImplementation(async () => [pin({ libraryId: 7 })])
      renderWithProviders({ ui: <HomePage />, account: fakeAccount({ isOwner: false }) })
      await waitFor(() => {
        expect(shelf('Films')).toBeInTheDocument()
        expect(shelf('Clips')).toBeInTheDocument()
      })
    })

    it('shows every library its row while the account pinned none on this server', async () => {
      accountPins.mockImplementation(async () => [pin({ serverId: MELEYS_ID, libraryId: 5 })])
      renderWithProviders({ ui: <HomePage />, account: fakeAccount() })
      await waitFor(() => {
        expect(shelf('Films')).toBeInTheDocument()
        expect(shelf('Clips')).toBeInTheDocument()
      })
    })
  })
})
