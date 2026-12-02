import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  type Hero,
  type Home,
  type HomeSearch,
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
import { itemSummary, library, matchedMovie, mediaItem, showEntry } from '@/test/fixtures'
import { album } from '@/test/music'
import { fakeBinge } from '@/test/fakeBinge'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'
import { EPISODE_TWO, SEASON_ONE_CARD, SEVERANCE } from '@/test/tv'
import { asDesktop, downloadsMain } from '@/test/desktop'
import { useShelfOrders } from '@/stores/shelfOrders'

const LIBRARIES = [
  library({ id: 2, name: 'Films', settings: { ...library().settings, kind: 'movies' } }),
  library({ id: 3, name: 'Series', settings: { ...library().settings, kind: 'shows' } }),
  library({ id: 5, name: 'Clips', settings: { ...library().settings, kind: 'other' } }),
]

const shelf = (name: string) => screen.getByRole('region', { name })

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
    home: spyOn(api, 'getHome'),
    hero: spyOn(api, 'getHero'),
    albums: spyOn(api, 'getHomeAlbums'),
    libraries: spyOn(api, 'listLibraries'),
    search: spyOn(api, 'searchHome'),
    item: spyOn(api, 'getItem'),
  }

  let fake = fakeBinge()

  beforeEach(() => {
    spies.hero.mockImplementation(async () => [])
    spies.albums.mockImplementation(async () => [])
    fake.restore()
    fake = fakeBinge()
  })

  const open = (home: Home) => {
    spies.home.mockImplementation(async () => home)
    spies.libraries.mockImplementation(async () => LIBRARIES)
    renderWithProviders({ ui: <HomePage /> })
  }

  afterEach(() => {
    cleanup()
    useShelfOrders.setState({ orders: {} })
    spies.home.mockReset()
    spies.libraries.mockReset()
    spies.search.mockReset()
    spies.hero.mockReset()
    spies.albums.mockReset()
    spies.item.mockReset()
    fake.restore()
  })

  it('stands in for its shelves while home is read, hiding the stand-ins from a screen reader', async () => {
    spies.home.mockImplementation(() => held<Home>().promise)
    spies.libraries.mockImplementation(async () => LIBRARIES)
    renderWithProviders({ ui: <HomePage /> })
    expect(await screen.findByText('Gathering your libraries')).toBeInTheDocument()
    expect(screen.queryAllByRole('listitem')).toEqual([])
  })

  it('stands in for the hero while its titles are read, apart from the shelves', async () => {
    spies.hero.mockImplementation(() => held<Hero>().promise)
    spies.home.mockImplementation(async () => ({ inProgress: [], shelves: [] }))
    spies.libraries.mockImplementation(async () => LIBRARIES)
    renderWithProviders({ ui: <HomePage /> })
    expect(await screen.findByText('Gathering the newest titles')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Gathering your libraries')).toBeNull())
  })

  it('shows no Back on a first visit, and steps back once the app has been browsed', async () => {
    open({ inProgress: [], shelves: [] })
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    // Home is the top of the app, so with nothing behind it there is no fallback link either.
    expect(screen.queryAllByRole('link')).toEqual([])
    cleanup()
    spies.home.mockImplementation(async () => ({ inProgress: [], shelves: [] }))
    renderWithProviders({ ui: <HomePage />, route: '/', behind: ['/libraries'] })
    expect(await screen.findByRole('button', { name: 'Back' })).toBeInTheDocument()
    expect(screen.queryAllByRole('link')).toEqual([])
  })

  it("shows a music library's row as its albums, one cover each, in the order the server gives", async () => {
    spies.albums.mockImplementation(async () => [
      {
        libraryId: 5,
        albums: [
          album({ id: 3, title: 'The Works', artists: [{ id: 1, name: 'Queen' }] }),
          album({ id: 4, title: 'Stage One', artists: [{ id: 2, name: 'Sean Paul' }] }),
        ],
      },
    ])
    open({
      inProgress: [],
      shelves: [{ libraryId: 5, type: 'media', media: [mediaItem({ id: 8, title: 'Clip' })] }],
    })
    const row = await screen.findByRole('region', { name: 'Clips' })
    await waitFor(() => expect(within(row).getByRole('link', { name: 'The Works' })).toBeTruthy())
    expect(within(row).getAllByRole('listitem')).toHaveLength(2)
    expect(within(row).queryByText('Clip')).toBeNull()
    expect(within(row).getByRole('link', { name: 'Sean Paul' })).toHaveAttribute(
      'href',
      '/artists/2',
    )
  })

  it("shows each album's card the date its row is in order of: when it was added, then when it came out", async () => {
    spies.albums.mockImplementation(async () => [
      {
        libraryId: 5,
        albums: [
          album({
            id: 3,
            title: 'LULU',
            releaseDate: '2020-12-18',
            addedAt: new Date(2026, 6, 3, 12).toISOString(),
          }),
        ],
      },
    ])
    open({
      inProgress: [],
      shelves: [{ libraryId: 5, type: 'media', media: [mediaItem({ id: 8, title: 'Clip' })] }],
    })
    const row = await screen.findByRole('region', { name: 'Clips' })
    expect(await within(row).findByText('Jul 3, 2026')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'Clips: Recently added. Show newly released' }),
    )
    expect(await within(row).findByText('Dec 18, 2020')).toBeInTheDocument()
    expect(within(row).queryByText('Jul 3, 2026')).toBeNull()
  })

  it("opens each library's row on what it gained last, and turns one to its newest releases", async () => {
    const added = matchedMovie({ id: 21, item: itemSummary({ id: 31, title: 'Added Last' }) })
    const newest = matchedMovie({ id: 22, item: itemSummary({ id: 32, title: 'Out Last' }) })
    spies.home.mockImplementation(async (query) => ({
      inProgress: [],
      shelves: [
        {
          libraryId: 2,
          type: HOME_SHELF_TYPES.media,
          media: [query?.order === SHELF_ORDERS.released ? newest : added],
        },
      ],
    }))
    spies.libraries.mockImplementation(async () => LIBRARIES)
    renderWithProviders({ ui: <HomePage /> })
    const toggle = await screen.findByRole('button', {
      name: 'Films: Recently added. Show newly released',
    })
    expect(toggle).toHaveTextContent('Recently added')
    expect(
      within(shelf('Films')).getAllByRole('link', { name: /Added Last/ })[0],
    ).toBeInTheDocument()
    // Nothing is turned yet, so the newest releases are never asked for.
    expect(spies.home).not.toHaveBeenCalledWith({ order: SHELF_ORDERS.released })

    await userEvent.click(toggle)
    expect(
      (await within(shelf('Films')).findAllByRole('link', { name: /Out Last/ }))[0],
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Films: Newly released. Show recently added' }),
    ).toHaveTextContent('Newly released')
    expect(useShelfOrders.getState().orders).toEqual({ 2: SHELF_ORDERS.released })
  })

  it('puts what is in progress first, then a row for each pinned library', async () => {
    open({
      inProgress: [{ media: EPISODE_TWO, poster: SEASON_ONE_CARD }],
      shelves: [
        { libraryId: 2, type: 'media', media: [matchedMovie()] },
        { libraryId: 3, type: 'shows', shows: [showEntry()] },
        { libraryId: 5, type: 'media', media: [mediaItem({ id: 8, title: 'Clip' })] },
      ],
    })
    await screen.findByRole('heading', { name: 'Films' })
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
      inProgress: [{ media: EPISODE_TWO, poster: SEASON_ONE_CARD }],
      shelves: [
        { libraryId: 2, type: 'media', media: [pictured] },
        { libraryId: 3, type: 'shows', shows: [showEntry()] },
      ],
    })
    const hero = await screen.findByRole('region', { name: 'Featured' })
    expect(within(hero).getByText('Featured in Films')).toBeInTheDocument()
    expect(within(hero).getByText('A line from the server.')).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map(spokenText)).toEqual([
      'Busboys',
      'Continue watching',
      'Films',
      'Series',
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
    open({ inProgress: [], shelves: [] })
    const binge = await screen.findByRole('region', { name: 'Binge' })
    await screen.findByRole('region', { name: 'Featured' })
    expect(screen.getAllByRole('heading', { level: 2 }).map(spokenText)).toEqual(['Busboys'])
    expect(within(binge).getByRole('link', { name: /Severance/ })).toHaveAttribute(
      'href',
      '/shows/4',
    )
    cleanup()
    asDesktop(downloadsMain())
    open({ inProgress: [], shelves: [] })
    await screen.findByRole('region', { name: 'Featured' })
    expect(await screen.findByRole('region', { name: 'Binge' })).toBeInTheDocument()
  })

  it('leaves the hero out when the server chose nothing', async () => {
    open({ inProgress: [], shelves: [{ libraryId: 2, type: 'media', media: [matchedMovie()] }] })
    await screen.findByRole('heading', { name: 'Films' })
    expect(screen.queryByRole('region', { name: 'Featured' })).toBeNull()
  })

  it("lays each library's row out as the library does: posters, shows, frame grabs", async () => {
    open({
      inProgress: [],
      shelves: [
        { libraryId: 2, type: 'media', media: [matchedMovie()] },
        { libraryId: 3, type: 'shows', shows: [showEntry()] },
        { libraryId: 5, type: 'media', media: [mediaItem({ id: 8, title: 'Clip' })] },
      ],
    })
    await screen.findByRole('heading', { name: 'Films' })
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
    })
    await screen.findByRole('heading', { name: 'Films' })
    expect(within(shelf('Films')).getByText(/^TMDB: /)).toBeInTheDocument()
    expect(within(shelf('Series')).getByText(/^Metacritic: 74/)).toBeInTheDocument()
    expect(within(shelf('Series')).queryByText(/^TMDB: /)).toBeNull()
    expect(within(shelf('Clips')).getByText(/^Metacritic: 74/)).toBeInTheDocument()
  })

  it('sizes every poster as its row or tile lays it out', async () => {
    open({
      inProgress: [{ media: EPISODE_TWO, poster: SEASON_ONE_CARD }],
      shelves: [
        { libraryId: 2, type: 'media', media: [matchedMovie()] },
        { libraryId: 3, type: 'shows', shows: [showEntry()] },
      ],
    })
    await screen.findByRole('heading', { name: 'Films' })
    const posters = ['Films', 'Series'].map((name) => shelf(name).querySelector('img'))
    expect(posters.map((poster) => poster?.getAttribute('sizes'))).toEqual([
      POSTER_SIZES.row,
      POSTER_SIZES.row,
    ])
    expect(posters.map((poster) => poster?.getAttribute('srcset')?.split(', ').length)).toEqual([
      3, 3,
    ])
  })

  it('shows the first nine videos in progress, and links to a page of every one', async () => {
    const watching = Array.from({ length: 10 }, (_, index) => ({
      media: mediaItem({ id: 100 + index, title: `Halfway ${index}`, position: 60 }),
      poster: null,
    }))
    open({ inProgress: watching, shelves: [] })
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
    open({ inProgress: watching, shelves: [] })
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
    open({ inProgress: watching, shelves: [] })
    await screen.findByRole('heading', { name: 'Continue watching' })
    expect(screen.queryByRole('link', { name: /See all/ })).toBeNull()
  })

  it('leaves the row out when nothing is in progress', async () => {
    open({ inProgress: [], shelves: [{ libraryId: 2, type: 'media', media: [matchedMovie()] }] })
    await screen.findByRole('heading', { name: 'Films' })
    expect(screen.queryByRole('heading', { name: 'Continue watching' })).toBeNull()
  })

  it('says when a pinned library has nothing in it yet', async () => {
    open({ inProgress: [], shelves: [{ libraryId: 5, type: 'media', media: [] }] })
    await screen.findByRole('heading', { name: 'Clips' })
    expect(within(shelf('Clips')).getByText('Nothing here yet.')).toBeInTheDocument()
  })

  it('explains how to fill it when nothing is pinned or in progress', async () => {
    open({ inProgress: [], shelves: [] })
    expect(await screen.findByText(/Pin a library/)).toBeInTheDocument()
  })

  it("tells a member the owner's pins fill it, since a member pins nothing", async () => {
    spies.home.mockImplementation(async () => ({ inProgress: [], shelves: [] }))
    spies.libraries.mockImplementation(async () => LIBRARIES)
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

    type ServeProps = { route?: string; found?: HomeSearch }

    const serve = ({ route = '/', found = FOUND }: ServeProps = {}) => {
      spies.home.mockImplementation(async () => HOME)
      spies.libraries.mockImplementation(async () => LIBRARIES)
      spies.search.mockImplementation(async () => found)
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
      spies.home.mockImplementation(async () => SHELVES)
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
      expect(await screen.findByRole('region', { name: 'Films' })).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Clips' })).toBeNull())
    })

    it("leaves out the owner's pin on a library this server does not list for the viewer", async () => {
      accountPins.mockImplementation(async () => [pin({ libraryId: 7 }), pin({ libraryId: 2 })])
      renderWithProviders({ ui: <HomePage />, account: fakeAccount({ isOwner: false }) })
      expect(await screen.findByRole('region', { name: 'Films' })).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Clips' })).toBeNull())
    })

    it('shows every row while the owner pinned only libraries the viewer may not see', async () => {
      accountPins.mockImplementation(async () => [pin({ libraryId: 7 })])
      renderWithProviders({ ui: <HomePage />, account: fakeAccount({ isOwner: false }) })
      expect(await screen.findByRole('region', { name: 'Films' })).toBeInTheDocument()
      expect(await screen.findByRole('region', { name: 'Clips' })).toBeInTheDocument()
    })

    it('shows every library its row while the account pinned none on this server', async () => {
      accountPins.mockImplementation(async () => [pin({ serverId: MELEYS_ID, libraryId: 5 })])
      renderWithProviders({ ui: <HomePage />, account: fakeAccount() })
      expect(await screen.findByRole('region', { name: 'Films' })).toBeInTheDocument()
      expect(await screen.findByRole('region', { name: 'Clips' })).toBeInTheDocument()
    })
  })
})
