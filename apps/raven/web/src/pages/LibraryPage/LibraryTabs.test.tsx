import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  type Account,
  type AdminLock,
  DEFAULT_SAGA_BACKDROP,
  type LibraryKind,
  type LibrarySettings,
} from '@raven/core'
import { api } from '@/lib/api'
import {
  aiSuggestion,
  itemSummary,
  library,
  libraryCounts,
  matchedMovie,
  mediaItem,
  showEntry,
  metadataHealth,
  unmatchedFile,
} from '@/test/fixtures'
import { fakeAccount } from '@/test/authClient'
import { playlistSummary } from '@/test/music'
import { renderLibraryPage } from '@/test/libraryPage'
import { answerListings, resetListings, spyOnListings } from '@/test/listings'
import { pollFast } from '@/test/polls'

type MovieProps = { id: number; title: string; year: number }

const movie = ({ id, title, year }: MovieProps) =>
  matchedMovie({ id, title, item: itemSummary({ id: id * 10, title, year }) })

describe('LibraryPage tabs', () => {
  const spies = {
    get: spyOn(api, 'getLibrary'),
    list: spyOn(api, 'listMedia'),
    inProgress: spyOn(api, 'listInProgress'),
    favourites: spyOn(api, 'listLibraryFavourites'),
    favouriteTitles: spyOn(api, 'listLibraryFavouriteTitles'),
    sagas: spyOn(api, 'listSagas'),
    unmatched: spyOn(api, 'listUnmatched'),
    duplicates: spyOn(api, 'listDuplicates'),
    dolbyVision: spyOn(api, 'listDolbyVision'),
    counts: spyOn(api, 'getLibraryCounts'),
    albums: spyOn(api, 'listAlbums'),
    playlists: spyOn(api, 'listPlaylists'),
    history: spyOn(api, 'listHistory'),
    lockState: spyOn(api, 'getLock'),
    health: spyOn(api, 'getMetadataHealth'),
    match: spyOn(api, 'matchLibrary'),
    setMatch: spyOn(api, 'setMatch'),
  }
  const listings = spyOnListings()

  beforeEach(() => {
    spies.list.mockImplementation(async () => [mediaItem({ id: 1, title: 'Wide' })])
    answerListings({ spies: listings, items: [mediaItem({ id: 1, title: 'Wide' })] })
    spies.inProgress.mockImplementation(async () => [])
    spies.favourites.mockImplementation(async () => [])
    spies.favouriteTitles.mockImplementation(async () => [])
    spies.sagas.mockImplementation(async () => [])
    spies.unmatched.mockImplementation(async () => [])
    spies.duplicates.mockImplementation(async () => [])
    spies.dolbyVision.mockImplementation(async () => ({ shows: [], files: [] }))
    spies.counts.mockImplementation(async () => libraryCounts())
    spies.albums.mockImplementation(async () => [])
    spies.playlists.mockImplementation(async () => [])
    spies.history.mockImplementation(async () => [])
    spies.lockState.mockImplementation(async () => ({ available: false, unlocked: false }))
    spies.health.mockImplementation(async () => metadataHealth())
  })

  afterEach(() => {
    cleanup()
    Object.values(spies).forEach((spy) => spy.mockReset())
    resetListings(listings)
  })

  type OpenProps = {
    kind?: LibraryKind
    route?: string
    behind?: string[]
    settings?: Partial<LibrarySettings>
    adminLock?: AdminLock
    account?: Account
  }

  const open = ({
    kind = 'movies',
    route = '/libraries/2',
    behind,
    settings = {},
    adminLock,
    account,
  }: OpenProps = {}) => {
    spies.get.mockImplementation(async () =>
      library({ id: 2, name: 'Films', settings: { ...library().settings, kind, ...settings } }),
    )
    renderLibraryPage({ route, behind, adminLock, account })
  }

  it('offers the tabs its type has, with All open first', async () => {
    open({ kind: 'documentaries' })
    const links = within(await screen.findByRole('navigation', { name: 'Sections' })).getAllByRole(
      'link',
    )
    const names = [
      'All',
      'In progress',
      'Favourites',
      'Sagas',
      'Not matched',
      'Duplicates',
      'Recently finished',
    ]
    expect(links).toHaveLength(names.length)
    names.forEach((name, index) => expect(links[index]).toHaveAccessibleName(name))
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/libraries/2',
      '/libraries/2/in-progress',
      '/libraries/2/favourites',
      '/libraries/2/sagas',
      '/libraries/2/not-matched',
      '/libraries/2/duplicates',
      '/libraries/2/finished',
    ])
    expect(screen.getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'page')
  })

  it('offers the same tabs as one picker for a phone, which opens the one picked in place of this one', async () => {
    const user = userEvent.setup()
    spies.counts.mockImplementation(async () => libraryCounts({ favourites: 5 }))
    open({ kind: 'movies' })
    const picker = await screen.findByRole('combobox', { name: 'Section' })
    expect(picker).toHaveValue('all')
    expect(
      await within(picker).findByRole('option', { name: 'Favourites · 5' }),
    ).toBeInTheDocument()
    await user.selectOptions(picker, 'Favourites · 5')
    expect(screen.getByTestId('address')).toHaveTextContent('/libraries/2/favourites')
    expect(screen.getByRole('link', { name: 'Favourites' })).toHaveAttribute('aria-current', 'page')
  })

  it('keeps what can be done to the library under Library, behind Manage on a narrow page', async () => {
    const user = userEvent.setup()
    open({ kind: 'movies' })
    const manage = await screen.findByRole('button', { name: 'Manage' })
    const tools = screen.getByRole('region', { name: 'Library' })
    expect(within(tools).getByRole('link', { name: /^History/ })).toBeInTheDocument()
    expect(manage).toHaveAttribute('aria-expanded', 'false')
    await user.click(manage)
    expect(manage).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(manage).toHaveAttribute('aria-expanded', 'false')
    await user.click(manage)
    await user.click(within(tools).getByText('Library'))
    expect(manage).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByTestId('address'))
    expect(manage).toHaveAttribute('aria-expanded', 'false')
  })

  it("draws the open tab's Play and Shuffle in the header and its tools beside the tabs", async () => {
    open({ kind: 'movies' })
    const header = (await screen.findByRole('heading', { name: 'Films' })).closest('header')
    if (!header) throw new Error('the library has no header')
    expect(await within(header).findByRole('button', { name: 'Play' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Shuffle' })).toBeInTheDocument()
    expect(within(header).queryByRole('searchbox')).toBeNull()
    expect(screen.getByRole('searchbox', { name: 'Search Films' })).toBeInTheDocument()
  })

  it('counts what every tab holds, the library counting All and Not matched and the account the rest', async () => {
    spies.get.mockImplementation(async () =>
      library({
        id: 2,
        name: 'Films',
        itemCount: 1204,
        unmatchedCount: 3,
        settings: { ...library().settings, kind: 'movies' },
      }),
    )
    spies.counts.mockImplementation(async () =>
      libraryCounts({ inProgress: 2, favourites: 5, sagas: 7, duplicates: 4, finished: 1500 }),
    )
    renderLibraryPage()
    const all = await screen.findByRole('link', { name: 'All' })
    expect(all).toHaveTextContent('All1,204')
    expect(await screen.findByRole('link', { name: 'Duplicates' })).toHaveTextContent('Duplicates4')
    expect(screen.getByRole('link', { name: 'Not matched' })).toHaveTextContent('Not matched3')
    expect(screen.getByRole('link', { name: 'In progress' })).toHaveTextContent('In progress2')
    expect(screen.getByRole('link', { name: 'Favourites' })).toHaveTextContent('Favourites5')
    expect(screen.getByRole('link', { name: 'Sagas' })).toHaveTextContent('Sagas7')
    expect(screen.getByRole('link', { name: 'Recently finished' })).toHaveTextContent(
      'Recently finished48+',
    )
    expect(spies.counts).toHaveBeenCalledWith(2)
    // The header says the counts aloud, so beside the tabs they are for the eye.
    expect(within(all).getByText('1,204')).toHaveAttribute('aria-hidden', 'true')
  })

  it('counts every tab of a music library: its albums, album artists, the playlists it lists and the unmatched albums', async () => {
    spies.counts.mockImplementation(async () =>
      libraryCounts({ albums: 1480, artists: 212, unmatchedAlbums: 9, inProgress: 1 }),
    )
    spies.playlists.mockImplementation(async () => [
      playlistSummary({ id: 1, name: 'Mine' }),
      playlistSummary({ id: 2, name: 'Theirs', isOwn: false }),
    ])
    open({ kind: 'music' })
    expect(await screen.findByRole('link', { name: 'Albums' })).toHaveTextContent('Albums1,480')
    expect(screen.getByRole('link', { name: 'Artists' })).toHaveTextContent('Artists212')
    expect(await screen.findByRole('link', { name: 'Playlists' })).toHaveTextContent('Playlists2')
    expect(screen.getByRole('link', { name: 'Unmatched albums' })).toHaveTextContent(
      'Unmatched albums9',
    )
    expect(screen.getByRole('link', { name: 'In progress' })).toHaveTextContent('In progress1')
  })

  it('leaves a music tab uncounted while its count is on its way, and after it fails', async () => {
    spies.counts.mockImplementation(() => new Promise(() => undefined))
    spies.playlists.mockImplementation(async () => {
      throw new Error('Playlists unavailable')
    })
    open({ kind: 'music' })
    expect(await screen.findByRole('link', { name: 'Albums' })).toHaveTextContent(/^Albums$/)
    expect(screen.getByRole('link', { name: 'Artists' })).toHaveTextContent(/^Artists$/)
    expect(screen.getByRole('link', { name: 'Unmatched albums' })).toHaveTextContent(
      /^Unmatched albums$/,
    )
    await waitFor(() => expect(spies.playlists).toHaveBeenCalled())
    expect(screen.getByRole('link', { name: 'Playlists' })).toHaveTextContent(/^Playlists$/)
  })

  it('asks for no playlists in a video library, which has no Playlists tab', async () => {
    open()
    await screen.findByRole('link', { name: 'In progress' })
    expect(spies.playlists).not.toHaveBeenCalled()
  })

  it('counts Not matched as 0 while every file is matched, as every other tab counts', async () => {
    open()
    expect(await screen.findByRole('link', { name: 'Not matched' })).toHaveTextContent(
      'Not matched0',
    )
    expect(screen.getByRole('link', { name: 'All' })).toHaveTextContent('All12')
  })

  it('marks each tab with its own icon', async () => {
    open()
    const links = within(await screen.findByRole('navigation', { name: 'Sections' })).getAllByRole(
      'link',
    )
    const icons = links.map((link) => link.querySelector('svg')?.getAttribute('data-icon') ?? null)
    expect(icons).toEqual(['grid', 'playback', 'heart', 'covers', 'alert', 'copy', 'check'])
  })

  it('leaves the tabs the account counts uncounted while their counts are on their way', async () => {
    spies.counts.mockImplementation(() => new Promise(() => undefined))
    open()
    expect(await screen.findByRole('link', { name: 'In progress' })).toHaveTextContent(
      /^In progress$/,
    )
    expect(screen.getByRole('link', { name: 'All' })).toHaveTextContent('All12')
  })

  it('opens Duplicates on the movies holding more than one file', async () => {
    const alexander = movie({ id: 4, title: 'Alexander', year: 2004 })
    spies.duplicates.mockImplementation(async () => [
      {
        itemId: 40,
        cards: [
          {
            entry: { media: { ...alexander, versions: 2 }, poster: null },
            files: [
              { media: alexander, cut: null },
              {
                media: { ...alexander, id: 5, fileName: 'Alexander Final Cut.mkv' },
                cut: { label: 'Final Cut', key: 'final' },
              },
            ],
          },
        ],
      },
    ])
    open({ route: '/libraries/2/duplicates' })
    expect(await screen.findByRole('heading', { name: 'Alexander' })).toBeInTheDocument()
    expect(spies.duplicates).toHaveBeenCalledWith(2)
    expect(spies.list).not.toHaveBeenCalled()
    expect(listings.mediaIndex).not.toHaveBeenCalled()
  })

  it('shows the Dolby Vision tab only while the library holds some', async () => {
    open({ kind: 'shows' })
    expect(await screen.findByRole('link', { name: 'In progress' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Dolby Vision' })).toBeNull()
    cleanup()
    spies.counts.mockImplementation(async () => libraryCounts({ dolbyVision: 2 }))
    open({ kind: 'shows' })
    expect(await screen.findByRole('link', { name: 'Dolby Vision' })).toHaveAttribute(
      'href',
      '/libraries/2/dolby-vision',
    )
  })

  it('lists each show with how many of its episodes are Dolby Vision, and the files that are no show’s', async () => {
    spies.counts.mockImplementation(async () => libraryCounts({ dolbyVision: 2 }))
    spies.dolbyVision.mockImplementation(async () => ({
      shows: [{ entry: showEntry({ episodes: 24 }), episodes: 3 }],
      files: [
        {
          media: mediaItem({ id: 9, title: 'Loose', hdr: true, isDolbyVisionOnly: true }),
          poster: null,
        },
      ],
    }))
    open({ kind: 'shows', route: '/libraries/2/dolby-vision' })
    expect(await screen.findByText('3 of 24 episodes in Dolby Vision')).toBeInTheDocument()
    expect(screen.getAllByText('Loose').length).toBeGreaterThan(0)
    expect(spies.dolbyVision).toHaveBeenCalledWith(2)
    expect(spies.list).not.toHaveBeenCalled()
    expect(listings.mediaIndex).not.toHaveBeenCalled()
  })

  it('lays each saga out as a deck of its posters, opening its own page', async () => {
    spies.sagas.mockImplementation(async () => [
      {
        tmdbId: '119',
        name: 'The Lord of the Rings Collection',
        backdrop: DEFAULT_SAGA_BACKDROP,
        media: [
          movie({ id: 7, title: 'The Fellowship of the Ring', year: 2001 }),
          movie({ id: 8, title: 'The Two Towers', year: 2002 }),
        ],
      },
    ])
    open()
    await userEvent.click(await screen.findByRole('link', { name: 'Sagas' }))
    const deck = await screen.findByRole('link', { name: /The Lord of the Rings Collection/ })
    expect(deck).toHaveAttribute('href', '/libraries/2/sagas/119')
    expect(deck).toHaveTextContent('2 movies · 2001 to 2002')
    expect(deck.querySelectorAll('img')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Sagas' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('address')).toHaveTextContent('/libraries/2/sagas')
  })

  it('asks for nothing but its own tab', async () => {
    open({ route: '/libraries/2/favourites' })
    await screen.findByText(/No favourites in Films yet/)
    expect(spies.list).not.toHaveBeenCalled()
    expect(listings.mediaIndex).not.toHaveBeenCalled()
    expect(spies.favourites).toHaveBeenCalledWith(2)
    expect(spies.favouriteTitles).toHaveBeenCalledWith(2)
  })

  it('shows a favourite show among the favourites, before the videos', async () => {
    spies.favouriteTitles.mockImplementation(async () => [
      itemSummary({ id: 4, type: 'show', title: 'Severance', year: 2022 }),
    ])
    spies.favourites.mockImplementation(async () => [
      { media: movie({ id: 7, title: 'Heat', year: 1995 }), poster: null },
    ])
    open({ kind: 'shows', route: '/libraries/2/favourites' })
    const show = await screen.findByRole('link', { name: /Severance/ })
    expect(show).toHaveAttribute('href', '/shows/4')
    const heat = await screen.findByText('Heat')
    expect(show.compareDocumentPosition(heat) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText(/No favourites in Films yet/)).not.toBeInTheDocument()
  })

  it('moves between tabs by their links, back to the listing with All', async () => {
    open()
    await screen.findByRole('link', { name: /Wide/ })
    await userEvent.click(screen.getByRole('link', { name: 'In progress' }))
    expect(await screen.findByText(/Nothing in progress in Films/)).toBeInTheDocument()
    expect(screen.getByTestId('address')).toHaveTextContent('/libraries/2/in-progress')
    await userEvent.click(screen.getByRole('link', { name: 'All' }))
    expect(await screen.findByRole('link', { name: /Wide/ })).toBeInTheDocument()
  })

  it('keeps the focus on the tab pressed, the page around the tabs staying put', async () => {
    open()
    await screen.findByRole('link', { name: /Wide/ })
    const header = screen.getByRole('heading', { name: 'Films' })
    await userEvent.click(screen.getByRole('link', { name: 'In progress' }))
    expect(await screen.findByText(/Nothing in progress in Films/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'In progress' })).toHaveFocus()
    expect(screen.getByRole('heading', { name: 'Films' })).toBe(header)
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}{Enter}')
    expect(await screen.findByRole('link', { name: /Wide/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All' })).toHaveFocus()
  })

  it('swaps tabs in place, so Back leaves the library rather than stepping through them', async () => {
    open({ behind: ['/movies/1'] })
    await screen.findByRole('link', { name: /Wide/ })
    await userEvent.click(screen.getByRole('link', { name: 'In progress' }))
    expect(await screen.findByText(/Nothing in progress in Films/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Favourites' }))
    expect(await screen.findByText(/No favourites in Films yet/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByTestId('address')).toHaveTextContent(/^\/movies\/1$/)
  })

  it('says why nothing is in progress in a library that does not save where videos stop', async () => {
    open({ route: '/libraries/2/in-progress', settings: { saveProgress: false } })
    expect(await screen.findByText(/does not save where videos stop/)).toBeInTheDocument()
  })

  it('shows what is in progress, each with the poster its card wears', async () => {
    spies.inProgress.mockImplementation(async () => [
      { media: movie({ id: 7, title: 'Heat', year: 1995 }), poster: null },
    ])
    open({ route: '/libraries/2/in-progress' })
    expect(await screen.findByRole('link', { name: 'Play Heat' })).toHaveAttribute(
      'href',
      '/watch/7',
    )
  })

  it('plays what is in progress from Play, the most recent first, and shuffles it', async () => {
    spies.inProgress.mockImplementation(async () => [
      { media: movie({ id: 7, title: 'Heat', year: 1995 }), poster: null },
      { media: movie({ id: 8, title: 'Ronin', year: 1998 }), poster: null },
    ])
    open({ route: '/libraries/2/in-progress' })
    await screen.findByRole('link', { name: 'Play Heat' })
    expect(screen.getByRole('button', { name: 'Shuffle' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(await screen.findByText('Watching 7')).toBeInTheDocument()
  })

  it('keeps Play and Shuffle at the top of In progress while it is empty, with nothing to play', async () => {
    open({ route: '/libraries/2/in-progress' })
    await screen.findByText(/Nothing in progress in/)
    expect(screen.getByRole('button', { name: 'Shuffle' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled()
  })

  it('lists the files not matched, with how to fix them', async () => {
    spies.unmatched.mockImplementation(async () => [
      unmatchedFile({ id: 9, title: 'Unknown Thing', match: 'unmatched' }),
    ])
    open({ route: '/libraries/2/not-matched' })
    expect(
      await screen.findByText(/choose Fix match to point it at the right movie/),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Unknown Thing/ })).toBeInTheDocument()
  })

  it('groups the files not matched of a TV library by show folder', async () => {
    spies.unmatched.mockImplementation(async () =>
      [1, 2].map((id) =>
        unmatchedFile({
          id,
          title: `Archie - S01E0${id}`,
          folder: 'Archie/Season 1',
          fileName: `Archie - S01E0${id}.mkv`,
          match: 'unmatched',
        }),
      ),
    )
    open({ kind: 'shows', route: '/libraries/2/not-matched' })
    expect(
      await screen.findByText(
        'Choose Fix match beside a show to point its folder at the right show.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Archie/ })).toHaveTextContent('2 episodes')
    expect(screen.getByRole('button', { name: 'Fix match for Archie' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Archie - S01E01/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /^Archie/ }))
    expect(screen.getByRole('link', { name: /Archie - S01E01/ })).toBeInTheDocument()
  })

  it("offers the AI lookup's suggestion for a show folder, and accepts it as Fix match would", async () => {
    spies.unmatched.mockImplementation(async () =>
      [1, 2].map((id) =>
        unmatchedFile({
          id,
          title: `Archie - S01E0${id}`,
          folder: 'Archie/Season 1',
          fileName: `Archie - S01E0${id}.mkv`,
          aiSuggestion: aiSuggestion(),
        }),
      ),
    )
    spies.setMatch.mockImplementation(async () => mediaItem({ id: 1, match: 'manual' }))
    open({ kind: 'shows', route: '/libraries/2/not-matched' })
    expect(
      await screen.findByText('Suggested: Archie: The Man Who Became Cary Grant (2023)'),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Fix match for Archie' })).toHaveLength(1)
    spies.unmatched.mockImplementation(async () => [])
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Accept Archie: The Man Who Became Cary Grant (2023) for Archie',
      }),
    )
    expect(spies.setMatch).toHaveBeenCalledWith({ mediaId: 1, tmdbId: '201000' })
    await waitFor(() =>
      expect(
        screen.queryByText('Suggested: Archie: The Man Who Became Cary Grant (2023)'),
      ).toBeNull(),
    )
  })

  it('shows what was not matched, and the suggestions, with no way to fix them while the admin lock is on', async () => {
    spies.unmatched.mockImplementation(async () => [
      ...[1, 2].map((id) =>
        unmatchedFile({
          id,
          title: `Archie - S01E0${id}`,
          folder: 'Archie/Season 1',
          fileName: `Archie - S01E0${id}.mkv`,
          aiSuggestion: aiSuggestion(),
        }),
      ),
      unmatchedFile({
        id: 3,
        title: 'Cesar 911 - S01E01',
        folder: 'Cesar 911/Season 1',
        fileName: 'Cesar 911 - S01E01.mkv',
      }),
    ])
    open({
      kind: 'shows',
      route: '/libraries/2/not-matched',
      adminLock: { state: 'on', available: true },
    })
    expect(
      await screen.findByText(
        'Turn the admin lock off in Settings to point these at the right show.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Suggested: Archie: The Man Who Became Cary Grant (2023)'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Cesar 911/ })).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: /^(Accept|Fix match) / })).toEqual([])
  })

  it('tells a member that only the owner can point the files at the right title', async () => {
    spies.unmatched.mockImplementation(async () => [unmatchedFile({ id: 3 })])
    open({ kind: 'shows', route: '/libraries/2/not-matched', account: fakeAccount() })
    expect(
      await screen.findByText('Only the owner can point these at the right show.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/admin lock/i)).toBeNull()
  })

  it("offers the AI lookup's suggestion for a movie above the files", async () => {
    spies.unmatched.mockImplementation(async () => [
      unmatchedFile({
        id: 9,
        title: 'Archie',
        year: 2023,
        folder: 'Archie (2023)',
        fileName: 'Archie (2023).mkv',
        aiSuggestion: aiSuggestion({ place: 'Archie (2023)' }),
      }),
    ])
    spies.setMatch.mockImplementation(async () => mediaItem({ id: 9, match: 'manual' }))
    open({ route: '/libraries/2/not-matched' })
    const suggested = await screen.findByRole('region', { name: 'Suggested by AI' })
    await userEvent.click(
      within(suggested).getByRole('button', {
        name: 'Accept Archie: The Man Who Became Cary Grant (2023) for Archie (2023)',
      }),
    )
    expect(spies.setMatch).toHaveBeenCalledWith({ mediaId: 9, tmdbId: '201000' })
    expect(screen.getByRole('link', { name: /Archie/ })).toBeInTheDocument()
  })

  it('reads the count of files not matched again once Match again settles on its tab', async () => {
    pollFast()
    const films = (unmatchedCount: number) =>
      library({
        id: 2,
        name: 'Films',
        unmatchedCount,
        settings: { ...library().settings, kind: 'movies' },
      })
    const lost = (match: 'pending' | 'unmatched') => [
      unmatchedFile({ id: 9, title: 'Unknown Thing', match }),
    ]
    spies.health.mockImplementation(async () => metadataHealth())
    spies.get.mockImplementation(async () => films(1))
    spies.unmatched.mockImplementation(async () => lost('unmatched'))
    renderLibraryPage({ route: '/libraries/2/not-matched' })
    await screen.findByText('Movies · 12 videos · 1 not matched')
    // Match again sends the file back to pending, and the pass leaves it unmatched again.
    spies.match.mockImplementation(async () => films(0))
    spies.unmatched.mockImplementationOnce(async () => lost('pending'))
    const button = screen.getByRole('button', { name: 'Match again Films' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
    expect(await screen.findByText('Movies · 12 videos')).toBeInTheDocument()
    // The tab polls while a file is pending; once none is, the library is read again.
    expect(await screen.findByText('Movies · 12 videos · 1 not matched')).toBeInTheDocument()
  })

  it('reads the files not matched again once the AI lookups end, showing what they suggest', async () => {
    pollFast()
    const lookups = { pending: 1 }
    spies.health.mockImplementation(async () =>
      metadataHealth({ ai: 'ok', aiRemaining: 199, aiPending: lookups.pending }),
    )
    spies.unmatched.mockImplementation(async () => [
      unmatchedFile({
        id: 9,
        title: 'Archie',
        year: 2023,
        folder: 'Archie (2023)',
        fileName: 'Archie (2023).mkv',
        aiSuggestion: lookups.pending > 0 ? null : aiSuggestion({ place: 'Archie (2023)' }),
      }),
    ])
    open({ route: '/libraries/2/not-matched' })
    expect(await screen.findByRole('link', { name: /Archie/ })).toBeInTheDocument()
    await waitFor(() => expect(spies.health).toHaveBeenCalled())
    expect(screen.queryByRole('region', { name: 'Suggested by AI' })).toBeNull()
    // The lookup still under way ends, and leaves a suggestion.
    lookups.pending = 0
    expect(
      await screen.findByText('Suggested: Archie: The Man Who Became Cary Grant (2023)'),
    ).toBeInTheDocument()
  })

  it('reads health no more while the AI lookup is off', async () => {
    pollFast()
    spies.health.mockImplementation(async () => metadataHealth({ pending: 1 }))
    spies.unmatched.mockImplementation(async () => [
      unmatchedFile({ id: 9, title: 'Unknown Thing', match: 'pending' }),
    ])
    open({ route: '/libraries/2/not-matched' })
    // The listing polls while its file is pending; health is read once.
    await waitFor(() => expect(spies.unmatched.mock.calls.length).toBeGreaterThan(3))
    expect(spies.health).toHaveBeenCalledTimes(1)
  })

  it('shows the most recently finished, with a way to the whole history', async () => {
    spies.history.mockImplementation(async () => [
      {
        media: movie({ id: 7, title: 'Heat', year: 1995 }),
        lastPlayedAt: new Date().toISOString(),
        plays: 2,
        furthest: 100,
        watched: true,
        marked: false,
        poster: null,
      },
    ])
    open({ route: '/libraries/2/finished' })
    expect(await screen.findByText('Today · 2 plays')).toBeInTheDocument()
    expect(spies.history).toHaveBeenCalledWith({ libraryId: 2, limit: 48, watchedOnly: true })
    expect(screen.getByRole('link', { name: 'Full history' })).toHaveAttribute(
      'href',
      '/libraries/2/history',
    )
  })

  it('says a video also counts when it is marked watched, with nothing finished yet', async () => {
    open({ route: '/libraries/2/finished' })
    expect(
      await screen.findByText(
        'Nothing finished in Films yet. A video counts once playback gets 95% of the way through, or when you mark it watched.',
      ),
    ).toBeInTheDocument()
  })

  it("opens All in place of a tab the library's type does not have", async () => {
    open({ kind: 'other', route: '/libraries/2/sagas' })
    expect(await screen.findByRole('link', { name: /Wide/ })).toBeInTheDocument()
    expect(screen.getByTestId('address')).toHaveTextContent(/^\/libraries\/2$/)
  })

  it('finds nothing at an address that names no tab', async () => {
    open({ route: '/libraries/2/all' })
    expect(await screen.findByText('Nothing lives at this address')).toBeInTheDocument()
  })

  it('keeps the tabs of a locked library hidden until the PIN is entered', async () => {
    spies.lockState.mockImplementation(async () => ({ available: true, unlocked: false }))
    open({ route: '/libraries/2/favourites', settings: { locked: true } })
    await screen.findByRole('region', { name: 'Locked' })
    expect(screen.queryByRole('navigation', { name: 'Sections' })).toBeNull()
    expect(spies.favourites).not.toHaveBeenCalled()
  })
})
