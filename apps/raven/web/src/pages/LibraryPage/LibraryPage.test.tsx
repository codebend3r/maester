import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type {
  AdminLock,
  Library,
  LibrarySettings,
  LibraryViewChange,
  ListingIndex,
  MediaItem,
  MediaSort,
  ShowListingIndex,
} from '@raven/core'
import { useToasts } from '@raven/ui'
import { api } from '@/lib/api'
import { POSTER_SIZES } from '@/lib/posters'
import {
  itemSummary,
  library,
  libraryCounts,
  matchedMovie,
  mediaItem,
  metadataHealth,
  showEntry,
} from '@/test/fixtures'
import { held } from '@/test/held'
import { renderLibraryPage } from '@/test/libraryPage'
import { moveOnScreen, startOnScreen } from '@/test/viewport'
import {
  answerListings,
  mediaIndexOf,
  mediaPageOf,
  resetListings,
  showIndexOf,
  spyOnListings,
} from '@/test/listings'
import { pollFast } from '@/test/polls'
import { useLibraryViews } from '@/stores/libraryViews'

const ISO = '2026-10-17T09:00:00.000Z'

const WIDE = mediaItem({ id: 1, title: 'Wide', width: 3840, height: 2160 })
const FULL = mediaItem({ id: 2, title: 'Full', width: 1920, height: 1080 })
const ITEMS = [WIDE, FULL, mediaItem({ id: 3, title: 'Also full', width: 1920, height: 800 })]

describe('LibraryPage', () => {
  const spies = {
    get: spyOn(api, 'getLibrary'),
    list: spyOn(api, 'listMedia'),
    view: spyOn(api, 'setLibraryView'),
    lockState: spyOn(api, 'getLock'),
    lock: spyOn(api, 'lock'),
    unlock: spyOn(api, 'unlock'),
    ratings: spyOn(api, 'updateLibraryRatings'),
    markers: spyOn(api, 'scanLibraryMarkers'),
    counts: spyOn(api, 'getLibraryCounts').mockImplementation(async () => libraryCounts()),
  }
  const listings = spyOnListings()
  const state: { sent: LibraryViewChange[]; listed: Array<{ sort?: MediaSort; seed?: number }> } = {
    sent: [],
    listed: [],
  }

  type ServeProps = {
    settings?: Partial<LibrarySettings>
    items?: MediaItem[]
    route?: string
    adminLock?: AdminLock
  }

  // Serves one library whose settings change as the page saves them.
  const serve = ({
    settings = {},
    items = ITEMS,
    route = '/libraries/2',
    adminLock,
  }: ServeProps = {}) => {
    const current: { library: Library } = {
      library: library({ id: 2, settings: { ...library().settings, ...settings } }),
    }
    spies.get.mockImplementation(async () => current.library)
    spies.list.mockImplementation(async (request) => {
      state.listed.push({ sort: request.sort, seed: request.seed })
      return items
    })
    answerListings({ spies: listings, items })
    listings.mediaPage.mockImplementation(async (request) => {
      state.listed.push({ sort: request.sort, seed: request.seed })
      return mediaPageOf({ items, offset: request.offset, limit: request.limit })
    })
    spies.view.mockImplementation(async ({ change }) => {
      state.sent.push(change)
      current.library = {
        ...current.library,
        settings: { ...current.library.settings, ...change },
      }
      return current.library
    })
    return renderLibraryPage({ route, adminLock })
  }

  // A library long enough for three pages: 140 titles under A, then 10 under Z.
  const MANY = Array.from({ length: 150 }, (_, n) =>
    mediaItem({ id: n + 1, title: n < 140 ? `Alpha ${n}` : `Zulu ${n}` }),
  )

  // The stand-in at a place in the listing, while its page is not read.
  const slotAt = async (place: number): Promise<Element> => {
    const found = await waitFor(() => {
      const slot = document.querySelector(`[data-slot="${place}"]`)
      if (!slot) throw new Error(`no stand-in at ${place}`)
      return slot
    })
    return found
  }

  // Where each page the listing asked for starts.
  const pagesRead = () => listings.mediaPage.mock.calls.map(([request]) => request.offset ?? 0)

  afterEach(() => {
    cleanup()
    spies.get.mockReset()
    spies.list.mockReset()
    spies.view.mockReset()
    spies.lockState.mockReset()
    spies.lock.mockReset()
    spies.unlock.mockReset()
    spies.ratings.mockReset()
    spies.markers.mockReset()
    resetListings(listings)
    state.sent = []
    state.listed = []
  })

  it('opens on what the libraries list knows while the library itself is read', async () => {
    spies.get.mockImplementation(() => held<Library>().promise)
    listings.mediaIndex.mockImplementation(() => held<ListingIndex>().promise)
    renderLibraryPage({ libraries: [library({ id: 2, name: 'Films' })] })
    expect(await screen.findByRole('heading', { level: 1, name: 'Films' })).toBeInTheDocument()
    expect(screen.getByText('Gathering the videos')).toBeInTheDocument()
  })

  it('puts the icon the side menu shows beside the name', async () => {
    spies.get.mockImplementation(() => held<Library>().promise)
    renderLibraryPage({
      libraries: [
        library({
          id: 2,
          name: 'UFC',
          settings: { ...library().settings, kind: 'sports', icon: 'octagon' },
        }),
      ],
    })
    const title = await screen.findByRole('heading', { level: 1, name: 'UFC' })
    expect(title.querySelector('svg')?.dataset.icon).toBe('octagon')
  })

  it('stands in for the library while it is read, with nothing of it known yet', async () => {
    spies.get.mockImplementation(() => held<Library>().promise)
    renderLibraryPage()
    expect(await screen.findByText('Opening the library')).toBeInTheDocument()
  })

  it('says why its videos could not be read', async () => {
    spies.get.mockImplementation(async () => library({ id: 2 }))
    listings.mediaIndex.mockImplementation(async () => {
      throw new Error('The server is away.')
    })
    const { client } = renderLibraryPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('The server is away.')
    await waitFor(() => expect(client.isFetching()).toBe(0))
  })

  it('opens on the grid with newest releases first, ignoring saved view and sort', async () => {
    serve({ settings: { view: 'list', sort: 'largest' } })
    expect(await screen.findByRole('link', { name: 'Wide' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Grid' })).toHaveAttribute('aria-pressed', 'true')
    expect(state.listed.at(-1)?.sort).toBe('year-new')
    expect(screen.getByLabelText('Sort')).toHaveValue('release')
    expect(screen.getByRole('button', { name: 'Order: Newest first' })).toBeInTheDocument()
  })

  it('opens in the view the address asks for', async () => {
    serve({ settings: { sort: 'largest' }, route: '/libraries/2?view=list&sort=largest' })
    expect(await screen.findByRole('table', { name: 'Videos' })).toBeInTheDocument()
    expect(screen.getByLabelText('Sort')).toHaveValue('size')
    expect(screen.getByRole('button', { name: 'Order: Largest first' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true')
    expect(state.listed.at(-1)?.sort).toBe('largest')
  })

  it('shows on each card the value the library is sorted by', async () => {
    serve({ settings: { sort: 'largest' }, route: '/libraries/2?view=grid&sort=largest' })
    expect(await screen.findAllByText('1.6 GB')).toHaveLength(ITEMS.length)
  })

  it('opens on the search, sort, view and grouping the address carries', async () => {
    serve({
      settings: { view: 'grid', sort: 'title' },
      route: '/libraries/2?q=wide&sort=largest&view=list&group=codec',
    })
    expect(await screen.findByRole('table', { name: 'Videos' })).toBeInTheDocument()
    expect(screen.getByLabelText('Search Movies')).toHaveValue('wide')
    expect(screen.getByLabelText('Sort')).toHaveValue('size')
    expect(state.listed.at(-1)?.sort).toBe('largest')
    expect(listings.mediaPage.mock.calls.at(-1)?.[0]?.search).toBe('wide')
    expect(listings.mediaIndex.mock.calls.at(-1)?.[0]?.search).toBe('wide')
  })

  it('writes each change of view and the search into the address', async () => {
    serve()
    await screen.findByRole('link', { name: 'Wide' })
    await userEvent.click(screen.getByRole('button', { name: 'List' }))
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'File size')
    expect(screen.getByTestId('address').textContent).toBe('/libraries/2?view=list&sort=largest')
    await userEvent.type(screen.getByLabelText('Search Movies'), 'wide')
    await waitFor(() =>
      expect(screen.getByTestId('address').textContent).toBe(
        '/libraries/2?view=list&sort=largest&q=wide',
      ),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Grid' }))
    expect(screen.getByTestId('address').textContent).toBe(
      '/libraries/2?view=grid&sort=largest&q=wide',
    )
  })

  it('saves a new sort to the library, highest first to start, and lists in that order', async () => {
    serve()
    await screen.findByRole('link', { name: 'Wide' })
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'Bitrate')
    expect(state.sent).toEqual([{ sort: 'bitrate-high' }])
    expect(state.listed.at(-1)?.sort).toBe('bitrate-high')
  })

  it('keeps the sort and view picked for that library alone, on this browser', async () => {
    useLibraryViews.setState({ choices: { 5: { sort: 'title' } } })
    serve()
    await screen.findByRole('link', { name: 'Wide' })
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'File size')
    await userEvent.click(screen.getByRole('button', { name: 'Covers' }))
    expect(useLibraryViews.getState().choices).toEqual({
      2: { sort: 'largest', view: 'covers' },
      5: { sort: 'title' },
    })
    expect(state.sent).toEqual([{ sort: 'largest' }])
  })

  it('opens on the sort and view it was last left in, written into the address', async () => {
    useLibraryViews.setState({ choices: { 2: { sort: 'first-aired-new', view: 'covers' } } })
    serve({ settings: { kind: 'shows' } })
    await waitFor(() =>
      expect(screen.getByTestId('address').textContent).toBe(
        '/libraries/2?sort=first-aired-new&view=covers',
      ),
    )
    expect(screen.getByLabelText('Sort')).toHaveValue('firstAired')
    expect(screen.getByRole('button', { name: 'Covers' })).toHaveAttribute('aria-pressed', 'true')
    expect(state.listed.map(({ sort }) => sort)).not.toContain('year-new')
  })

  it('lets a sort and view in the address win over the kept ones', async () => {
    useLibraryViews.setState({ choices: { 2: { sort: 'title', view: 'covers' } } })
    serve({ route: '/libraries/2?sort=largest&view=list' })
    await screen.findByRole('link', { name: 'Wide' })
    expect(screen.getByTestId('address').textContent).toBe('/libraries/2?sort=largest&view=list')
    expect(state.listed.at(-1)?.sort).toBe('largest')
  })

  it('turns the order around with the button beside the sort', async () => {
    serve({ settings: { sort: 'title' }, route: '/libraries/2?sort=title' })
    await screen.findByRole('link', { name: 'Wide' })
    await userEvent.click(screen.getByRole('button', { name: 'Order: A to Z' }))
    expect(state.sent.at(-1)).toEqual({ sort: 'title-desc' })
    expect(await screen.findByRole('button', { name: 'Order: Z to A' })).toBeInTheDocument()
    expect(state.listed.at(-1)?.sort).toBe('title-desc')
  })

  it('has no order to turn around while random', async () => {
    serve({ settings: { sort: 'random' }, route: '/libraries/2?sort=random' })
    await screen.findByRole('link', { name: 'Wide' })
    expect(screen.getByLabelText('Sort')).toHaveValue('random')
    expect(screen.queryByRole('button', { name: /^Order:/ })).toBeNull()
  })

  it('switches the view straight away for the visit, in the address, and saves none of it', async () => {
    serve()
    await screen.findByRole('link', { name: 'Wide' })
    await userEvent.click(screen.getByRole('button', { name: 'Tiles' }))
    expect(screen.getByRole('button', { name: 'Tiles' })).toHaveAttribute('aria-pressed', 'true')
    expect(state.sent).toEqual([])
  })

  it('lays the videos out as bare covers, each opening where its card would', async () => {
    serve({ route: '/libraries/2?view=covers' })
    const cover = await screen.findByRole('link', { name: 'Wide' })
    expect(cover).toHaveAttribute('href', '/watch/1')
    expect(cover).toHaveTextContent('')
    expect(screen.getByRole('button', { name: 'Covers' })).toHaveAttribute('aria-pressed', 'true')
  })

  it("lays a Movies library's covers out as posters that open each movie's page", async () => {
    serve({
      settings: { kind: 'movies' },
      route: '/libraries/2?view=covers',
      items: [matchedMovie()],
    })
    const cover = await screen.findByRole('link', { name: 'Busboys' })
    expect(cover.getAttribute('href')).toStartWith('/movies/40')
    expect(cover.querySelector('img')).toHaveAttribute('sizes', POSTER_SIZES.cover)
  })

  it('groups by resolution, and offers the other groupings only in that view', async () => {
    serve()
    await screen.findByRole('link', { name: 'Wide' })
    expect(screen.queryByLabelText('Group by')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Grouped' }))
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['4K, 1 video', '1080p, 2 videos'])
    await userEvent.selectOptions(screen.getByLabelText('Group by'), 'Video codec')
    expect(state.sent.at(-1)).toEqual({ groupBy: 'codec' })
  })

  it('folds every bucket to start, and opens one on a click', async () => {
    serve({ settings: { groupBy: 'resolution' }, route: '/libraries/2?view=grouped' })
    await screen.findByRole('link', { name: 'Wide' })
    const heading = screen
      .getAllByRole('heading', { level: 2 })
      .find((candidate) => candidate.textContent === '4K, 1 video')
    if (!heading) throw new Error('no 4K bucket')
    const bucket = heading.closest('details')
    expect(bucket).not.toBeNull()
    expect(bucket).not.toHaveAttribute('open')
    await userEvent.click(heading)
    expect(bucket).toHaveAttribute('open')
    expect(screen.getByRole('link', { name: 'Wide' })).toBeInTheDocument()
  })

  it('never buckets a Movies library by matched and not matched, even when that was saved', async () => {
    serve({
      settings: { groupBy: 'match', kind: 'movies' },
      route: '/libraries/2?view=grouped',
      items: [
        mediaItem({ id: 1, title: 'Found', match: 'matched' }),
        mediaItem({ id: 2, title: 'Lost', match: 'unmatched' }),
      ],
    })
    await screen.findByRole('link', { name: 'Found' })
    expect(screen.getByLabelText('Group by')).toHaveValue('resolution')
    const groupings = within(screen.getByLabelText('Group by'))
      .getAllByRole('option')
      .map((option) => option.textContent)
    expect(groupings).not.toContain('Matched or not')
    expect(screen.queryByRole('heading', { level: 2, name: /Matched/ })).toBeNull()
  })

  it('does not offer match buckets to a library of no particular type', async () => {
    serve({
      settings: { groupBy: 'resolution', kind: 'other' },
      route: '/libraries/2?view=grouped',
    })
    await screen.findByRole('link', { name: 'Wide' })
    const groupings = within(screen.getByLabelText('Group by'))
      .getAllByRole('option')
      .map((option) => option.textContent)
    expect(groupings).not.toContain('Matched or not')
  })

  it('shows the grouping an Other library really uses when the address asks for match', async () => {
    serve({ settings: { kind: 'other' }, route: '/libraries/2?view=grouped&group=match' })
    await screen.findByRole('link', { name: 'Wide' })
    const select = screen.getByLabelText('Group by')
    expect(select).toHaveValue('resolution')
    expect(within(select).getByRole('option', { selected: true })).toHaveTextContent('Resolution')
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['4K, 1 video', '1080p, 2 videos'])
  })

  it('plays the first video in the order shown', async () => {
    serve({ settings: { sort: 'largest' } })
    await screen.findByRole('link', { name: 'Wide' })
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(await screen.findByText('Watching 1')).toBeInTheDocument()
  })

  it('plays the first video of the first bucket in the grouped view', async () => {
    serve({ route: '/libraries/2?view=grouped', items: [FULL, WIDE] })
    await screen.findByRole('link', { name: 'Wide' })
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(await screen.findByText('Watching 1')).toBeInTheDocument()
  })

  it('shuffles to a random video whatever the sort, reading a random deal only when pressed', async () => {
    serve({ settings: { sort: 'title' } })
    await screen.findByRole('link', { name: 'Wide' })
    expect(listings.mediaPage.mock.calls.map(([request]) => request.sort)).not.toContain('random')
    // Each video drops in first, so the shuffle deals the listing backwards.
    const random = spyOn(Math, 'random').mockReturnValue(0)
    try {
      await userEvent.click(screen.getByRole('button', { name: 'Shuffle' }))
      expect(await screen.findByText('Watching 3')).toBeInTheDocument()
    } finally {
      random.mockRestore()
    }
    expect(listings.mediaPage).toHaveBeenLastCalledWith({
      libraryId: 2,
      search: '',
      sort: 'random',
      seed: 0,
      offset: 0,
      limit: 200,
    })
  })

  it('lays out a place for every video, and reads no page until its places near the screen', async () => {
    startOnScreen(false)
    try {
      serve({ items: MANY, settings: { sort: 'title' }, route: '/libraries/2?sort=title' })
      await slotAt(149)
      expect(document.querySelectorAll('[data-slot]')).toHaveLength(150)
      expect(listings.mediaPage).not.toHaveBeenCalled()

      moveOnScreen({ target: await slotAt(0), isOnScreen: true })
      expect(await screen.findByRole('link', { name: 'Alpha 0' })).toBeInTheDocument()
      expect(pagesRead()).toEqual([0])
      expect(screen.queryByRole('link', { name: 'Zulu 140' })).toBeNull()

      moveOnScreen({ target: await slotAt(130), isOnScreen: true })
      expect(await screen.findByRole('link', { name: 'Zulu 149' })).toBeInTheDocument()
      expect(pagesRead()).toEqual([0, 120])
      expect(screen.queryByRole('link', { name: 'Alpha 60' })).toBeNull()
    } finally {
      startOnScreen(true)
    }
  })

  it('jumps at once to the place a mark names, and reads the page found there', async () => {
    startOnScreen(false)
    const scrolled = spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {})
    try {
      serve({ items: MANY, settings: { sort: 'title' }, route: '/libraries/2?sort=title' })
      moveOnScreen({ target: await slotAt(0), isOnScreen: true })
      await screen.findByRole('link', { name: 'Alpha 0' })
      const picker = screen.getByRole('navigation', { name: 'Jump to a letter' })
      await userEvent.click(within(picker).getByRole('button', { name: 'Z' }))
      const landed = await slotAt(140)
      expect(scrolled.mock.contexts).toEqual([landed])
      expect(scrolled).toHaveBeenCalledWith({ behavior: 'instant', block: 'start' })
      expect(pagesRead()).toEqual([0])

      moveOnScreen({ target: landed, isOnScreen: true })
      expect(await screen.findByRole('link', { name: 'Zulu 140' })).toBeInTheDocument()
      expect(pagesRead()).toEqual([0, 120])
    } finally {
      scrolled.mockRestore()
      startOnScreen(true)
    }
  })

  it('reads the pages not read yet when every card is selected', async () => {
    startOnScreen(false)
    try {
      serve({ items: MANY, settings: { sort: 'title' }, route: '/libraries/2?sort=title' })
      moveOnScreen({ target: await slotAt(0), isOnScreen: true })
      await screen.findByRole('link', { name: 'Alpha 0' })
      await userEvent.click(screen.getByRole('button', { name: 'Select' }))
      await userEvent.click(screen.getByRole('button', { name: 'Select all' }))
      expect(await screen.findByText('150 selected')).toBeInTheDocument()
      expect(pagesRead().toSorted((a, b) => a - b)).toEqual([0, 60, 120])
    } finally {
      startOnScreen(true)
    }
  })

  it('says so when the cards to select could not all be read', async () => {
    startOnScreen(false)
    try {
      serve({ items: MANY, settings: { sort: 'title' }, route: '/libraries/2?sort=title' })
      moveOnScreen({ target: await slotAt(0), isOnScreen: true })
      await screen.findByRole('link', { name: 'Alpha 0' })
      listings.mediaPage.mockImplementation(async () => {
        throw new Error('The server is away.')
      })
      await userEvent.click(screen.getByRole('button', { name: 'Select' }))
      await userEvent.click(screen.getByRole('button', { name: 'Select all' }))
      expect(
        await screen.findByText('Could not read every card to select. Try again.'),
      ).toHaveAttribute('role', 'alert')
      expect(screen.getByText('0 selected')).toBeInTheDocument()
    } finally {
      startOnScreen(true)
    }
  })

  it('reads every row before a column of the list sorts them', async () => {
    startOnScreen(false)
    try {
      serve({
        items: MANY,
        settings: { sort: 'title' },
        route: '/libraries/2?view=list&sort=title',
      })
      moveOnScreen({ target: await slotAt(0), isOnScreen: true })
      await screen.findByRole('link', { name: 'Alpha 0' })
      await userEvent.click(screen.getByRole('button', { name: 'Title' }))
      expect(await screen.findByRole('link', { name: 'Zulu 149' })).toBeInTheDocument()
      expect(pagesRead().toSorted((a, b) => a - b)).toEqual([0, 60, 120])
    } finally {
      startOnScreen(true)
    }
  })

  it('says why a page could not be read, keeping the rest', async () => {
    serve()
    listings.mediaPage.mockImplementation(async () => {
      throw new Error('The page is away.')
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('The page is away.')
  })

  it('offers the letters of its titles down the side', async () => {
    serve({ settings: { sort: 'title' }, route: '/libraries/2?view=grid&sort=title' })
    const picker = await screen.findByRole('navigation', { name: 'Jump to a letter' })
    const enabled = within(picker)
      .getAllByRole('button')
      .filter((button) => !button.hasAttribute('disabled'))
      .map((button) => button.textContent)
    expect(enabled).toEqual(['A', 'F', 'W'])
  })

  it('steps through what the listing is sorted by, a movie library grouped included', async () => {
    serve({
      settings: { kind: 'movies', sort: 'resolution-high' },
      route: '/libraries/2?view=grouped&sort=resolution-high',
    })
    const picker = await screen.findByRole('navigation', { name: 'Jump to a resolution' })
    const enabled = within(picker)
      .getAllByRole('button')
      .filter((button) => !button.hasAttribute('disabled'))
      .map((button) => button.textContent)
    expect(enabled).toEqual(['4K', '1080'])
    expect(screen.queryByRole('navigation', { name: 'Jump to a letter' })).toBeNull()
  })

  it('has no strip down the side in a random order, which has nothing to jump by', async () => {
    serve({ settings: { sort: 'random' }, route: '/libraries/2?view=grid' })
    await screen.findByRole('link', { name: 'Wide' })
    expect(screen.queryByRole('navigation', { name: /^Jump to/ })).toBeNull()
  })

  it('says what type of library it is', async () => {
    serve({ settings: { kind: 'movies' } })
    expect(await screen.findByText('Movies · 12 videos')).toBeInTheDocument()
  })

  it("links to the library's history", async () => {
    serve()
    expect(await screen.findByRole('link', { name: 'History Movies' })).toHaveAttribute(
      'href',
      '/libraries/2/history',
    )
  })

  it('scans intros and credits for this library from one button', async () => {
    spies.markers.mockResolvedValue(library({ id: 2 }))
    serve({ settings: { kind: 'movies' } })
    await userEvent.click(await screen.findByRole('button', { name: /^Scan intros and credits/ }))
    expect(spies.markers).toHaveBeenCalledWith(2)
    await waitFor(() =>
      expect(useToasts.getState().toasts.map((toast) => toast.message)).toEqual([
        'Intro and credits scan queued.',
      ]),
    )
  })

  it('reports a refused intro and credits scan', async () => {
    spies.markers.mockRejectedValue(new Error('Scans are stopped'))
    serve({ settings: { kind: 'movies' } })
    await userEvent.click(await screen.findByRole('button', { name: /^Scan intros and credits/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Scans are stopped')
  })

  it('updates the library’s ratings from its header', async () => {
    spies.ratings.mockImplementation(async () => library({ id: 2 }))
    serve()
    await userEvent.click(await screen.findByRole('button', { name: 'Update ratings Movies' }))
    expect(spies.ratings).toHaveBeenCalledWith(2)
  })

  it('says why updating ratings was refused, below the tabs', async () => {
    spies.ratings.mockRejectedValue(new Error('The server is busy'))
    serve()
    await userEvent.click(await screen.findByRole('button', { name: 'Update ratings Movies' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not update ratings: The server is busy',
    )
  })

  it('shows running ratings under the scan status, while the admin lock is off', async () => {
    spies.get.mockImplementation(async () =>
      library({
        id: 2,
        ratingsRefresh: { state: 'running', done: 1200, total: 3400, startedAt: ISO },
      }),
    )
    answerListings({ spies: listings, items: ITEMS })
    renderLibraryPage()
    expect(await screen.findByText('Updating ratings · 1,200 of 3,400')).toBeInTheDocument()
  })

  it('shows no ratings status while the admin lock is on', async () => {
    spies.get.mockImplementation(async () =>
      library({
        id: 2,
        ratingsRefresh: { state: 'running', done: 1200, total: 3400, startedAt: ISO },
      }),
    )
    answerListings({ spies: listings, items: ITEMS })
    renderLibraryPage({ adminLock: { state: 'on', available: true } })
    await screen.findByRole('link', { name: /^History/ })
    expect(screen.queryByText(/Updating ratings/)).toBeNull()
  })

  it('reads the listings again once the refresh finishes, as scores change with no event', async () => {
    pollFast()
    spies.get.mockImplementationOnce(async () =>
      library({
        id: 2,
        ratingsRefresh: { state: 'running', done: 1, total: 3, startedAt: ISO },
      }),
    )
    // The poll that finds it finished waits for the test, so it lands inside act().
    const finished = held<Library>()
    spies.get.mockImplementation(() => finished.promise)
    const rescored = [...ITEMS, mediaItem({ id: 4, title: 'Rescored' })]
    listings.mediaIndex.mockImplementationOnce(async () => mediaIndexOf({ items: ITEMS }))
    listings.mediaIndex.mockImplementation(async () => mediaIndexOf({ items: rescored }))
    listings.mediaPage.mockImplementationOnce(async () => mediaPageOf({ items: ITEMS }))
    listings.mediaPage.mockImplementation(async () => mediaPageOf({ items: rescored }))
    renderLibraryPage()
    await screen.findByText('Updating ratings · 1 of 3')
    await waitFor(() => expect(spies.get.mock.calls.length).toBeGreaterThan(1))
    await act(async () =>
      finished.answer(library({ id: 2, ratingsRefresh: { state: 'idle', finishedAt: ISO } })),
    )
    // A boolean, as a failed match on an element prints its whole DOM and starves the poll.
    await waitFor(() => expect(!!screen.queryByText(/Updating ratings/)).toBe(false))
    expect(await screen.findByRole('link', { name: 'Rescored' })).toBeInTheDocument()
  })

  it('sorts and reverses from the Sort menu a phone has', async () => {
    const user = userEvent.setup()
    serve({ settings: { kind: 'movies' } })
    await user.click(await screen.findByRole('button', { name: 'Sort and order' }))
    const menu = screen.getByRole('menu', { name: 'Sort and order' })
    expect(within(menu).getByRole('menuitemradio', { name: 'Rating' })).toBeChecked()
    expect(within(menu).getByRole('menuitemradio', { name: 'Highest first' })).toBeChecked()
    expect(within(menu).getByRole('menuitemradio', { name: 'TMDB' })).toBeChecked()
    await user.click(within(menu).getByRole('menuitemradio', { name: 'Release date' }))
    await waitFor(() => expect(screen.getByLabelText('Sort')).toHaveValue('release'))
    await user.click(screen.getByRole('button', { name: 'Sort and order' }))
    await user.click(screen.getByRole('menuitemradio', { name: 'Oldest first' }))
    await user.click(screen.getByRole('button', { name: 'Sort and order' }))
    expect(screen.getByRole('menuitemradio', { name: 'Oldest first' })).toBeChecked()
    await user.click(screen.getByRole('menuitemradio', { name: 'File size' }))
    await waitFor(() => expect(screen.getByLabelText('Sort')).toHaveValue('size'))
  })

  it('changes the view and the grouping from the View menu', async () => {
    const user = userEvent.setup()
    serve()
    await screen.findByRole('link', { name: 'Wide' })
    await user.click(screen.getByRole('button', { name: 'View options' }))
    await user.click(screen.getByRole('menuitemradio', { name: 'Grouped' }))
    expect(screen.getByRole('button', { name: 'Grouped' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'View options' }))
    const menu = screen.getByRole('menu', { name: 'View options' })
    expect(within(menu).getByRole('menuitemradio', { name: 'Grouped' })).toBeChecked()
    await user.click(within(menu).getByRole('menuitemradio', { name: 'Video codec' }))
    expect(state.sent.at(-1)).toEqual({ groupBy: 'codec' })
  })

  it('lists what a TV library shows in the View menu', async () => {
    const user = userEvent.setup()
    serve({ settings: { kind: 'shows' } })
    await user.click(await screen.findByRole('button', { name: 'View options' }))
    const menu = screen.getByRole('menu', { name: 'View options' })
    expect(within(menu).getByRole('menuitemradio', { name: 'Shows' })).toBeChecked()
    await user.click(within(menu).getByRole('menuitemradio', { name: 'Episodes' }))
    expect(screen.getByLabelText('Show')).toHaveValue('episodes')
  })

  it('leaves the scans, Update ratings, Match again and Edit out while the admin lock is on', async () => {
    serve({ settings: { kind: 'movies' }, adminLock: { state: 'on', available: true } })
    expect(await screen.findByRole('link', { name: /^History/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Quick scan/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Full scan/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Scan intros and credits/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Update ratings/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Match again/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Edit/ })).toBeNull()
  })

  it('still saves how the library is sorted while the admin lock is on', async () => {
    serve({ adminLock: { state: 'on', available: true } })
    await screen.findByRole('link', { name: 'Wide' })
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'size')
    expect(state.sent.at(-1)).toMatchObject({ sort: expect.any(String) })
  })

  it('has nothing to play or shuffle in an empty library', async () => {
    serve({ items: [] })
    await screen.findByText(/No videos in these folders yet/)
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Shuffle' })).toBeDisabled()
  })

  it('keeps a locked library shut, offering the owner Unlock without asking for the PIN', async () => {
    spies.lockState.mockImplementation(async () => ({ available: true, unlocked: false }))
    serve({ settings: { locked: true } })
    const locked = await screen.findByRole('region', { name: 'Locked' })
    expect(locked).toHaveTextContent('This library is locked')
    expect(screen.queryByText('Movies')).toBeNull()
    expect(screen.queryByRole('search')).toBeNull()
    expect(state.listed).toEqual([])
    expect(listings.mediaIndex).not.toHaveBeenCalled()
    expect(within(locked).getByRole('button', { name: 'Unlock with PIN' })).toBeEnabled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers no Unlock to a caller who cannot enter the PIN', async () => {
    spies.lockState.mockImplementation(async () => ({ available: false, unlocked: false }))
    serve({ settings: { locked: true } })
    const locked = await screen.findByRole('region', { name: 'Locked' })
    expect(within(locked).queryByRole('button')).toBeNull()
  })

  it('opens a locked library once the right PIN is pressed on the pad', async () => {
    const lock = { unlocked: false }
    spies.lockState.mockImplementation(async () => ({ available: true, unlocked: lock.unlocked }))
    spies.unlock.mockImplementation(async () => {
      lock.unlocked = true
      return { available: true, unlocked: true }
    })
    serve({ settings: { locked: true } })
    await userEvent.click(await screen.findByRole('button', { name: 'Unlock with PIN' }))
    const pad = within(screen.getByRole('dialog', { name: 'Unlock library' }))
    expect(pad.getByRole('button', { name: 'Unlock' })).toBeDisabled()
    await userEvent.click(pad.getByRole('button', { name: '1' }))
    await userEvent.click(pad.getByRole('button', { name: '2' }))
    await userEvent.click(pad.getByRole('button', { name: '9' }))
    await userEvent.click(pad.getByRole('button', { name: 'Delete the last digit' }))
    await userEvent.click(pad.getByRole('button', { name: '0' }))
    expect(pad.getByText('3 digits entered')).toBeInTheDocument()
    await userEvent.click(pad.getByRole('button', { name: 'Unlock' }))
    expect(spies.unlock).toHaveBeenCalledWith('120')
    expect(await screen.findByRole('link', { name: /Wide/ })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('takes the PIN from the keyboard too, Enter unlocking', async () => {
    spies.lockState.mockImplementation(async () => ({ available: true, unlocked: false }))
    spies.unlock.mockImplementation(async () => ({ available: true, unlocked: true }))
    serve({ settings: { locked: true } })
    await userEvent.click(await screen.findByRole('button', { name: 'Unlock with PIN' }))
    const pad = within(screen.getByRole('dialog', { name: 'Unlock library' }))
    await userEvent.click(pad.getByRole('button', { name: '4' }))
    await userEvent.keyboard('321{Backspace}5{Enter}')
    expect(spies.unlock).toHaveBeenCalledWith('4325')
  })

  it("keeps a locked library shut on a wrong PIN, saying the server's reason", async () => {
    spies.lockState.mockImplementation(async () => ({ available: true, unlocked: false }))
    spies.unlock.mockImplementation(async () => {
      throw new Error('Wrong PIN.')
    })
    serve({ settings: { locked: true } })
    await userEvent.click(await screen.findByRole('button', { name: 'Unlock with PIN' }))
    const pad = within(screen.getByRole('dialog', { name: 'Unlock library' }))
    await userEvent.click(pad.getByRole('button', { name: '7' }))
    await userEvent.click(pad.getByRole('button', { name: 'Unlock' }))
    expect(await pad.findByRole('alert')).toHaveTextContent('Wrong PIN.')
    expect(pad.getByText('0 digits entered')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Locked' })).toBeInTheDocument()
  })

  it('closes the pad on Cancel, leaving the library shut', async () => {
    spies.lockState.mockImplementation(async () => ({ available: true, unlocked: false }))
    serve({ settings: { locked: true } })
    await userEvent.click(await screen.findByRole('button', { name: 'Unlock with PIN' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(spies.unlock).not.toHaveBeenCalled()
  })

  it('asks for no PIN once an unlocked library is locked again', async () => {
    const lock = { unlocked: true }
    spies.lockState.mockImplementation(async () => ({ available: true, unlocked: lock.unlocked }))
    spies.lock.mockImplementation(async () => {
      lock.unlocked = false
      return { available: true, unlocked: false }
    })
    serve({ settings: { locked: true } })
    await screen.findByRole('link', { name: /Wide/ })
    await userEvent.click(screen.getByRole('button', { name: 'Lock' }))
    const locked = await screen.findByRole('region', { name: 'Locked' })
    expect(within(locked).getByRole('button', { name: 'Unlock with PIN' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows nothing of a locked library but the lock: no name, counts, tabs or tools', async () => {
    spies.lockState.mockImplementation(async () => ({ available: true, unlocked: false }))
    serve({ settings: { locked: true } })
    await screen.findByRole('region', { name: 'Locked' })
    expect(screen.queryByRole('heading', { name: /Movies/ })).toBeNull()
    expect(screen.queryByText(/videos/)).toBeNull()
    expect(screen.queryByRole('button', { name: /^Edit/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Quick scan/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Update ratings/ })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says how many tries are left after a wrong PIN', async () => {
    const lock = { triesLeft: 5 }
    spies.lockState.mockImplementation(async () => ({
      available: true,
      unlocked: false,
      triesAllowed: 5,
      triesLeft: lock.triesLeft,
      pausedUntil: null,
    }))
    spies.unlock.mockImplementation(async () => {
      lock.triesLeft -= 1
      throw new Error('That PIN is not right.')
    })
    serve({ settings: { locked: true } })
    await userEvent.click(await screen.findByRole('button', { name: 'Unlock with PIN' }))
    const pad = within(screen.getByRole('dialog', { name: 'Unlock library' }))
    await userEvent.click(pad.getByRole('button', { name: '7' }))
    await userEvent.click(pad.getByRole('button', { name: 'Unlock' }))
    expect(await pad.findByText('Wrong PIN. 4 tries left.')).toBeInTheDocument()
    expect(pad.getByText('1 of 5 tries used')).toBeInTheDocument()
  })

  it('gives the pad way to the pause once every try is used', async () => {
    const until = Date.now() + 4 * 60 * 60_000
    spies.lockState.mockImplementation(async () => ({
      available: true,
      unlocked: false,
      triesAllowed: 5,
      triesLeft: 0,
      pausedUntil: until,
    }))
    serve({ settings: { locked: true } })
    await userEvent.click(await screen.findByRole('button', { name: 'Unlock with PIN' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Too many wrong PINs' }))
    expect(dialog.getByText(/Unlocking is paused for 4 hours/)).toBeInTheDocument()
    expect(dialog.queryByRole('button', { name: '1' })).toBeNull()
    await userEvent.click(dialog.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows an unlocked library, with a way to lock it again', async () => {
    spies.lockState.mockImplementation(async () => ({ available: true, unlocked: true }))
    spies.lock.mockImplementation(async () => ({ available: true, unlocked: false }))
    serve({ settings: { locked: true } })
    expect(await screen.findByRole('link', { name: /Wide/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Lock' }))
    expect(spies.lock).toHaveBeenCalledTimes(1)
  })
})

describe('LibraryPage for TV shows', () => {
  const unknownEpisode = (match: 'unmatched' | 'pending') =>
    mediaItem({
      id: 30,
      title: 'Unknown Show - S01E01',
      folder: 'Unknown Show/Season 1',
      fileName: 'Unknown Show - S01E01.mkv',
      match,
    })

  const spies = {
    get: spyOn(api, 'getLibrary'),
    shows: spyOn(api, 'listShows'),
    list: spyOn(api, 'listMedia'),
    health: spyOn(api, 'getMetadataHealth'),
    match: spyOn(api, 'matchLibrary'),
    counts: spyOn(api, 'getLibraryCounts').mockImplementation(async () =>
      libraryCounts({ shows: 3 }),
    ),
  }
  const listings = spyOnListings()

  afterEach(() => {
    cleanup()
    resetListings(listings)
    spies.get.mockReset()
    spies.shows.mockReset()
    spies.list.mockReset()
    spies.health.mockReset()
    spies.match.mockReset()
  })

  const answerTv = (settings: Partial<LibrarySettings> = {}) => {
    spies.get.mockImplementation(async () =>
      library({
        id: 2,
        name: 'TV',
        unmatchedCount: 1,
        settings: { ...library().settings, kind: 'shows', ...settings },
      }),
    )
    spies.health.mockImplementation(async () => metadataHealth())
    spies.match.mockImplementation(async () =>
      library({ id: 2, name: 'TV', settings: { ...library().settings, kind: 'shows' } }),
    )
    spies.shows.mockImplementation(async () => ({
      shows: [showEntry()],
      unmatched: [unknownEpisode('unmatched')],
    }))
    answerListings({
      spies: listings,
      shows: [showEntry()],
      unmatched: [unknownEpisode('unmatched')],
    })
  }

  // A library opens on its type's own view, so one asked for rides in the address.
  const serve = (settings: Partial<LibrarySettings> = {}) => {
    answerTv(settings)
    renderLibraryPage(settings.view == null ? {} : { route: `/libraries/2?view=${settings.view}` })
  }

  it("stands wide show cards in while a TV library's shows are read", async () => {
    answerTv()
    listings.showIndex.mockImplementation(() => held<ShowListingIndex>().promise)
    const { container } = renderLibraryPage()
    expect(await screen.findByText('Gathering the shows')).toBeInTheDocument()
    expect(container.querySelectorAll('li.wide')).toHaveLength(6)
  })

  it('lists its shows open, and leaves the files no show was found for to Not matched', async () => {
    serve()
    expect(await screen.findByRole('link', { name: 'Severance' })).toHaveAttribute(
      'href',
      '/shows/4',
    )
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0)
    expect(document.querySelector('details')).toBeNull()
    expect(screen.queryByText('Matched')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Unknown Show/ })).toBeNull()
    expect(await screen.findByText('TV shows · 3 shows · 1 not matched')).toBeInTheDocument()
    expect(spies.list).not.toHaveBeenCalled()
    expect(spies.shows).not.toHaveBeenCalled()
    expect(listings.mediaIndex).not.toHaveBeenCalled()
  })

  it('says where the videos are while no show is found for any of them', async () => {
    answerTv()
    answerListings({ spies: listings, shows: [], unmatched: [unknownEpisode('unmatched')] })
    renderLibraryPage()
    expect(
      await screen.findByText(
        'No show is found for the videos in TV yet. They wait under Not matched.',
      ),
    ).toBeInTheDocument()
  })

  it('lists an Anime shows library as its shows, the same way', async () => {
    serve({ kind: 'animeShows' })
    expect(await screen.findByRole('link', { name: 'Severance' })).toHaveAttribute(
      'href',
      '/shows/4',
    )
    expect(await screen.findByText('Anime shows · 3 shows · 1 not matched')).toBeInTheDocument()
    expect(spies.list).not.toHaveBeenCalled()
    expect(spies.shows).not.toHaveBeenCalled()
    expect(listings.mediaIndex).not.toHaveBeenCalled()
  })

  it('asks the server to match the files no show was found for again', async () => {
    serve()
    await screen.findByText('Not matched')
    const button = screen.getByRole('button', { name: 'Match again TV' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
    expect(spies.match).toHaveBeenCalledWith(2)
  })

  it('reads the count of files not matched again once the matching pass settles', async () => {
    pollFast()
    serve()
    await screen.findByText('TV shows · 3 shows · 1 not matched')
    // Match again sends the file back to pending, and the pass leaves it unmatched again.
    spies.match.mockImplementation(async () =>
      library({
        id: 2,
        name: 'TV',
        unmatchedCount: 0,
        settings: { ...library().settings, kind: 'shows' },
      }),
    )
    listings.showIndex.mockImplementationOnce(async () =>
      showIndexOf({ shows: [showEntry()], unmatched: [unknownEpisode('pending')] }),
    )
    const button = screen.getByRole('button', { name: 'Match again TV' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
    expect(await screen.findByText('TV shows · 3 shows')).toBeInTheDocument()
    // The listing polls while a file is pending; once none is, the library is read again.
    expect(await screen.findByText('TV shows · 3 shows · 1 not matched')).toBeInTheDocument()
  })

  it('lays the shows out as a list when asked, each row playable', async () => {
    serve({ view: 'list' })
    const table = await screen.findByRole('table', { name: 'Shows' })
    expect(within(table).getByRole('link', { name: 'Severance' })).toHaveAttribute(
      'href',
      '/shows/4',
    )
    expect(within(table).getByRole('link', { name: 'Play Severance S01E02' })).toHaveAttribute(
      'href',
      '/watch/12',
    )
  })

  it('lays the shows out as bare covers when asked', async () => {
    serve({ view: 'covers' })
    const cover = await screen.findByRole('link', { name: 'Severance' })
    expect(cover).toHaveAttribute('href', '/shows/4')
    expect(screen.queryByText('9 episodes')).toBeNull()
  })

  it('lays the shows out as tiles when asked', async () => {
    serve({ view: 'tiles' })
    const tiles = await screen.findByRole('list', { name: 'Shows' })
    expect(within(tiles).getByRole('link', { name: 'Severance' })).toHaveAttribute(
      'href',
      '/shows/4',
    )
    expect(within(tiles).getByText('9 episodes')).toBeInTheDocument()
  })

  it('opens on its shows, and lists every season or every episode when asked', async () => {
    const severance = { id: 4, title: 'Severance' }
    const episode = (id: number, season: number, number: number) =>
      mediaItem({
        id,
        title: `Severance - S0${season}E0${number}`,
        match: 'matched',
        item: itemSummary({
          id: id * 10,
          type: 'episode',
          show: severance,
          season,
          episode: number,
        }),
      })
    const episodes = [episode(11, 1, 1), episode(12, 1, 2), episode(13, 2, 1)]
    serve()
    answerListings({
      spies: listings,
      items: episodes,
      shows: [showEntry()],
      unmatched: [unknownEpisode('unmatched')],
      seasons: [
        { show: showEntry().show, season: 1, episodes: 2, next: episode(11, 1, 1) },
        { show: showEntry().show, season: 2, episodes: 1, next: episode(13, 2, 1) },
      ],
    })
    await screen.findByRole('link', { name: 'Severance' })
    const level = screen.getByLabelText('Show')
    expect(level).toHaveValue('shows')
    expect(spies.list).not.toHaveBeenCalled()
    expect(listings.mediaPage).not.toHaveBeenCalled()

    await userEvent.selectOptions(level, 'seasons')
    expect(await screen.findByRole('link', { name: /Season 1/ })).toHaveAttribute(
      'href',
      '/shows/4/seasons/1',
    )
    expect(screen.getByRole('link', { name: /Season 2/ })).toHaveAttribute(
      'href',
      '/shows/4/seasons/2',
    )
    expect(screen.getByText('2 episodes')).toBeInTheDocument()
    expect(spies.list).not.toHaveBeenCalled()
    expect(spies.shows).not.toHaveBeenCalled()

    await userEvent.selectOptions(level, 'episodes')
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('link')
          .some((link) => link.getAttribute('href') === '/episodes/130?library=2'),
      ).toBe(true),
    )
    expect(screen.queryByRole('link', { name: /Season 1/ })).toBeNull()
  })

  it('reads a page of shows only as its places near the screen, and deals Shuffle a random page', async () => {
    const shows = Array.from({ length: 70 }, (_, n) =>
      showEntry({
        show: itemSummary({ id: 100 + n, type: 'show', title: `Show ${n}`, year: 2022 }),
        next: mediaItem({ id: 500 + n, title: `Show ${n} - S01E01` }),
      }),
    )
    startOnScreen(false)
    try {
      answerTv()
      answerListings({ spies: listings, shows })
      renderLibraryPage()
      const first = await waitFor(() => {
        const slot = document.querySelector('[data-slot="0"]')
        if (!slot) throw new Error('no stand-in at 0')
        return slot
      })
      await waitFor(() => expect(document.querySelectorAll('[data-slot]')).toHaveLength(70))
      expect(listings.showPage).not.toHaveBeenCalled()
      moveOnScreen({ target: first, isOnScreen: true })
      expect(await screen.findByRole('link', { name: 'Show 0' })).toHaveAttribute(
        'href',
        '/shows/100',
      )
      expect(listings.showPage.mock.calls.map(([request]) => request.offset ?? 0)).toEqual([0])
      expect(screen.queryByRole('link', { name: 'Show 65' })).toBeNull()

      await userEvent.click(screen.getByRole('button', { name: 'Shuffle' }))
      expect(await screen.findByText(/^Watching 5\d\d$/)).toBeInTheDocument()
      expect(listings.showPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: 'random', offset: 0, limit: 200 }),
      )
      expect(spies.shows).not.toHaveBeenCalled()
    } finally {
      startOnScreen(true)
    }
  })

  it('reads a page of seasons only as its places near the screen, and deals Shuffle a random page', async () => {
    const seasons = Array.from({ length: 70 }, (_, n) => ({
      show: itemSummary({ id: 100 + n, type: 'show', title: `Show ${n}`, year: 2022 }),
      season: 1,
      episodes: 8,
      next: mediaItem({ id: 500 + n, title: `Show ${n} - S01E01` }),
    }))
    startOnScreen(false)
    try {
      answerTv()
      answerListings({ spies: listings, shows: [showEntry()], seasons })
      renderLibraryPage()
      await userEvent.selectOptions(await screen.findByLabelText('Show'), 'seasons')
      expect(await screen.findByText('Show 59')).toBeInTheDocument()
      expect(document.querySelectorAll('[data-slot]')).toHaveLength(10)
      expect(screen.queryByText('Show 65')).toBeNull()

      const next = document.querySelector('[data-slot="60"]')
      if (!next) throw new Error('no stand-in at 60')
      moveOnScreen({ target: next, isOnScreen: true })
      expect(await screen.findByText('Show 65')).toBeInTheDocument()
      expect(listings.seasonPage.mock.calls.map(([request]) => request.offset ?? 0)).toEqual([
        0, 60,
      ])

      await userEvent.click(screen.getByRole('button', { name: 'Shuffle' }))
      expect(await screen.findByText(/^Watching 5\d\d$/)).toBeInTheDocument()
      expect(listings.seasonPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: 'random', offset: 0, limit: 200 }),
      )
    } finally {
      startOnScreen(true)
    }
  })

  it('offers no file sorts and no grouped view, and plays the next episode', async () => {
    serve()
    await screen.findByRole('link', { name: 'Severance' })
    const sorts = within(screen.getByLabelText('Sort'))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(sorts).toContain('Release date')
    expect(sorts).not.toContain('File size')
    expect(screen.queryByRole('button', { name: 'Grouped' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(screen.getByText('Watching 12')).toBeInTheDocument()
  })
})
