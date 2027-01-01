import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  type FoundTitle,
  type HomeSearch,
  type PersonMatch,
  type Rating,
  REQUESTS_COPY,
} from '@raven/core'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import { SEARCH_ASK, SiteSearch } from '@/components/SiteSearch/SiteSearch'
import { api } from '@/lib/api'
import { itemSummary, library, matchedMovie, personMatch, showEntry } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

const AddressProbe = () => {
  const { pathname, search } = useLocation()
  return <output aria-label="Current address">{`${pathname}${search}`}</output>
}

const LIBRARIES = [
  library({ id: 2, name: 'Films', settings: { ...library().settings, kind: 'movies' } }),
  library({ id: 3, name: 'Series', settings: { ...library().settings, kind: 'shows' } }),
]

const FOUND: HomeSearch = [
  { libraryId: 2, type: 'media', media: [matchedMovie()] },
  {
    libraryId: 3,
    type: 'shows',
    shows: [
      showEntry({
        show: itemSummary({ id: 9, type: 'show', title: 'Slow Horses', year: 2022 }),
      }),
    ],
  },
]

const GLADIATOR: FoundTitle = {
  type: 'movie',
  tmdbId: '558449',
  title: 'Gladiator III',
  released: '2027-11-19',
  poster: '/g3.jpg',
  ratings: [],
  libraryItemId: null,
}

// The film a library holds already.
const GLADIATOR_HELD: FoundTitle = {
  ...GLADIATOR,
  tmdbId: '98',
  title: 'Gladiator',
  libraryItemId: 40,
}

const open = (route: string) =>
  renderWithProviders({
    ui: (
      <>
        <AddressProbe />
        <SiteSearch />
        <Routes>
          <Route index element={<p>home</p>} />
          <Route path="movies/:id" element={<Link to="/movies/2">Another movie</Link>} />
          <Route path="shows/:id" element={<p>show</p>} />
          <Route path="people/:id" element={<p>person</p>} />
          <Route path="coming-soon" element={<p>coming soon</p>} />
          <Route path="coming-soon/:type/:tmdbId" element={<p>upcoming title</p>} />
        </Routes>
      </>
    ),
    route,
  })

const searchbox = () => screen.getByRole('combobox', { name: 'Search every library' })
const address = () => screen.getByLabelText('Current address')
const suggestions = () => screen.queryByRole('listbox', { name: 'Suggestions' })

describe('SiteSearch', () => {
  const spies = {
    search: spyOn(api, 'searchHome'),
    libraries: spyOn(api, 'listLibraries'),
    upcoming: spyOn(api, 'searchUpcoming'),
    people: spyOn(api, 'searchPeople'),
  }

  type ServeProps = { found?: HomeSearch; people?: PersonMatch[] }

  const serve = ({ found = FOUND, people = [] }: ServeProps = {}) => {
    spies.search.mockImplementation(async () => found)
    spies.people.mockImplementation(async () => people)
    spies.libraries.mockImplementation(async () => LIBRARIES)
  }

  afterEach(() => {
    cleanup()
    spies.search.mockReset()
    spies.libraries.mockReset()
    spies.upcoming.mockReset()
    spies.people.mockReset()
  })

  it('searches every movie and show on Coming soon, and Enter opens the first title', async () => {
    spies.upcoming.mockImplementation(async () => ({
      titles: [GLADIATOR, GLADIATOR_HELD],
    }))
    open('/coming-soon')
    const box = screen.getByRole('combobox', { name: 'Search all movies and shows' })
    expect(box).toHaveAttribute('placeholder', 'Search all movies and shows')
    await userEvent.type(box, 'gladiator')
    const list = await screen.findByRole('listbox', { name: 'Suggestions' })
    expect(await within(list).findByText('Gladiator III')).toBeInTheDocument()
    const [, owned] = within(list).getAllByRole('option')
    expect(owned).toHaveTextContent(REQUESTS_COPY.requests.inLibrary)
    expect(within(list).queryByText(/See all results/)).toBeNull()
    expect(spies.search).not.toHaveBeenCalled()
    expect(spies.upcoming).toHaveBeenLastCalledWith('gladiator')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(address()).toHaveTextContent('/coming-soon/movie/558449'))
  })

  it('takes the cursor when a way in asks for the search, as the phone More sheet does', () => {
    renderWithProviders({ ui: <SiteSearch />, route: '/', state: SEARCH_ASK })
    expect(searchbox()).toHaveFocus()
    cleanup()
    renderWithProviders({ ui: <SiteSearch />, route: '/' })
    expect(searchbox()).not.toHaveFocus()
  })

  it('starts empty away from home, whatever the page asks for', () => {
    open('/movies/1?q=bus')
    expect(searchbox()).toHaveValue('')
  })

  it('opens home on Enter from any other page, keeping what is typed, and not before', async () => {
    serve()
    open('/movies/1')
    await userEvent.type(searchbox(), 'bus')
    await waitFor(() => expect(spies.search).toHaveBeenCalled())
    expect(address()).toHaveTextContent(/^\/movies\/1$/)
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(address()).toHaveTextContent(/^\/\?q=bus$/))
    expect(screen.getByText('home')).toBeInTheDocument()
    expect(searchbox()).toHaveValue('bus')
  })

  it('leaves a page alone until something is typed', async () => {
    open('/movies/1')
    await act(async () => {
      await userEvent.click(screen.getByRole('link', { name: 'Another movie' }))
    })
    expect(address()).toHaveTextContent(/^\/movies\/2$/)
  })

  it('empties once a page other than home opens', async () => {
    renderWithProviders({
      ui: (
        <>
          <AddressProbe />
          <SiteSearch />
          <Routes>
            <Route index element={<Link to="/movies/1">Busboys</Link>} />
            <Route path="movies/:id" element={<p>movie</p>} />
          </Routes>
        </>
      ),
      route: '/?q=bus',
    })
    expect(searchbox()).toHaveValue('bus')
    await act(async () => {
      await userEvent.click(screen.getByRole('link', { name: 'Busboys' }))
    })
    await waitFor(() => expect(searchbox()).toHaveValue(''))
    expect(address()).toHaveTextContent(/^\/movies\/1$/)
  })

  describe('its suggestions', () => {
    it('waits for three letters, spaces aside, then asks once typing pauses, never per keystroke', async () => {
      serve()
      open('/movies/1')
      await userEvent.type(searchbox(), 'b u')
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 400))
      })
      expect(spies.search).not.toHaveBeenCalled()
      expect(suggestions()).toBeNull()
      await userEvent.type(searchbox(), 's')
      const list = await screen.findByRole('listbox', { name: 'Suggestions' })
      expect(spies.search.mock.calls).toEqual([['b us']])
      expect(
        within(list)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual([
        'BusboysMar 31, 1999·Films1080p HEVCTMDB: 8.2 out of 108.2/10TMDB',
        'Slow Horses2022·SeriesTMDB: 8.2 out of 108.2/10TMDB',
        'See all results for “b us”',
      ])
      expect(searchbox()).toHaveAttribute('aria-expanded', 'true')
    })

    it('opens the picked title with the arrows and Enter, the last row opening every result', async () => {
      serve()
      open('/movies/1')
      await userEvent.type(searchbox(), 'bus')
      await screen.findByRole('listbox', { name: 'Suggestions' })
      await userEvent.keyboard('{ArrowDown}{ArrowDown}')
      expect(screen.getByRole('option', { name: /Slow Horses/ })).toHaveAttribute(
        'aria-selected',
        'true',
      )
      await userEvent.keyboard('{Enter}')
      await waitFor(() => expect(address()).toHaveTextContent(/^\/shows\/9$/))
      expect(suggestions()).toBeNull()

      await userEvent.clear(searchbox())
      await userEvent.type(searchbox(), 'bus')
      await screen.findByRole('listbox', { name: 'Suggestions' })
      await userEvent.keyboard('{ArrowUp}{Enter}')
      await waitFor(() => expect(address()).toHaveTextContent(/^\/\?q=bus$/))
    })

    it("ends a title's row with its file's chips and two scores, its library's source first", async () => {
      const ratings: Rating[] = [
        { source: 'letterboxd', kind: 'critic', value: 5.9, votes: null },
        { source: 'imdb', kind: 'audience', value: 7.7, votes: 900 },
        { source: 'metacritic', kind: 'critic', value: 4.8, votes: null },
        { source: 'tmdb', kind: 'audience', value: 6.9, votes: 1200 },
      ]
      spies.search.mockImplementation(async () => [
        {
          libraryId: 2,
          type: 'media',
          media: [
            matchedMovie({ width: 3840, height: 2160, hdr: true, item: itemSummary({ ratings }) }),
          ],
        },
      ])
      spies.libraries.mockImplementation(async () => [
        library({
          id: 2,
          name: 'Films',
          settings: { ...library().settings, ratingsSource: 'metacritic' },
        }),
      ])
      open('/movies/1')
      await userEvent.type(searchbox(), 'bus')
      const row = await screen.findByRole('option', { name: /Busboys/ })
      expect(within(row).getByText('4K')).toBeInTheDocument()
      expect(within(row).getByText('HDR')).toBeInTheDocument()
      expect(within(row).getByText(/^Metacritic: 48/)).toBeInTheDocument()
      expect(within(row).getByText(/^Letterboxd: 3\.0/)).toBeInTheDocument()
      expect(within(row).queryByText(/^IMDb: /)).toBeNull()
      expect(within(row).queryByText(/^TMDB: /)).toBeNull()
    })

    it('opens a title on a click', async () => {
      serve()
      open('/movies/1')
      await userEvent.type(searchbox(), 'bus')
      await userEvent.click(await screen.findByRole('option', { name: /Busboys/ }))
      await waitFor(() => expect(address()).toHaveTextContent(/^\/movies\/40\?library=2$/))
    })

    it('hides on Escape and comes back once the text changes', async () => {
      serve()
      open('/movies/1')
      await userEvent.type(searchbox(), 'bus')
      await screen.findByRole('listbox', { name: 'Suggestions' })
      await userEvent.keyboard('{Escape}')
      expect(suggestions()).toBeNull()
      expect(searchbox()).toHaveAttribute('aria-expanded', 'false')
      await userEvent.type(searchbox(), 'b')
      expect(await screen.findByRole('listbox', { name: 'Suggestions' })).toBeInTheDocument()
    })

    it('says when nothing matches so far', async () => {
      serve({ found: [] })
      open('/movies/1')
      await userEvent.type(searchbox(), 'zzz')
      const list = await screen.findByRole('listbox', { name: 'Suggestions' })
      await waitFor(() =>
        expect(within(list).getByText('No title in your libraries matches')).toBeInTheDocument(),
      )
      expect(within(list).getAllByRole('option')).toHaveLength(1)
    })

    it('lists what the libraries hold under Available, then what none holds under Not available', async () => {
      serve()
      spies.upcoming.mockImplementation(async () => ({ titles: [GLADIATOR_HELD, GLADIATOR] }))
      open('/movies/1')
      await userEvent.type(searchbox(), 'bus')
      const list = await screen.findByRole('listbox', { name: 'Suggestions' })
      const available = await within(list).findByRole('group', { name: 'Available' })
      const unavailable = within(list).getByRole('group', { name: 'Not available' })
      expect(within(unavailable).getAllByRole('option')).toHaveLength(1)
      expect(
        [...list.querySelectorAll('[role="group"]')].map((group) =>
          group.getAttribute('aria-labelledby'),
        ),
      ).toEqual([available, unavailable].map((group) => group.getAttribute('aria-labelledby')))
      expect(await within(available).findByRole('option', { name: /Busboys/ })).toBeInTheDocument()
      expect(within(available).getByRole('option', { name: /See all results/ })).toBeInTheDocument()
      const requestable = await within(unavailable).findByRole('option', { name: /Gladiator III/ })
      expect(requestable).toHaveTextContent('Request')
      expect(spies.upcoming).toHaveBeenLastCalledWith('bus')
      await userEvent.click(requestable)
      await waitFor(() => expect(address()).toHaveTextContent('/coming-soon/movie/558449'))
    })

    it('shows each section as its own search answers, the slow one never holding the other up', async () => {
      const slow = Promise.withResolvers<HomeSearch>()
      spies.search.mockImplementation(() => slow.promise)
      spies.libraries.mockImplementation(async () => LIBRARIES)
      spies.upcoming.mockImplementation(async () => ({ titles: [GLADIATOR] }))
      open('/movies/1')
      await userEvent.type(searchbox(), 'bus')
      const list = await screen.findByRole('listbox', { name: 'Suggestions' })
      expect(await within(list).findByRole('option', { name: /Gladiator III/ })).toBeInTheDocument()
      const available = within(list).getByRole('group', { name: 'Available' })
      expect(within(available).getByText('Searching every library')).toBeInTheDocument()
      // The pick stays on its title as the rows above it arrive.
      await userEvent.keyboard('{ArrowUp}')
      expect(screen.getByRole('option', { name: /Gladiator III/ })).toHaveAttribute(
        'aria-selected',
        'true',
      )
      await act(async () => slow.resolve(FOUND))
      expect(await within(available).findByRole('option', { name: /Busboys/ })).toBeInTheDocument()
      expect(screen.getByRole('option', { name: /Gladiator III/ })).toHaveAttribute(
        'aria-selected',
        'true',
      )
    })

    it('lists the people whose names match between the two, each opening their page', async () => {
      serve({
        people: [
          personMatch(),
          personMatch({ id: 2, name: 'Only Writes', work: [] }),
          ...[3, 4, 5].map((id) => personMatch({ id, name: `Keanu ${id}` })),
        ],
      })
      spies.upcoming.mockImplementation(async () => ({ titles: [GLADIATOR] }))
      open('/movies/1')
      await userEvent.type(searchbox(), 'keanu')
      const list = await screen.findByRole('listbox', { name: 'Suggestions' })
      const people = await within(list).findByRole('group', { name: 'People' })
      await within(list).findByRole('option', { name: /Gladiator III/ })
      expect(
        within(list)
          .getAllByRole('group')
          .map((group) => group.firstElementChild?.textContent ?? ''),
      ).toEqual(['Available', 'People', 'Not available'])
      // Three at most, and no one a search shows no work of.
      const rows = within(people).getAllByRole('option')
      expect(rows.map((row) => row.textContent)).toEqual([
        'KRKeanu ReevesActor, producer12 titles',
        'K3Keanu 3Actor, producer12 titles',
        'K4Keanu 4Actor, producer12 titles',
      ])
      await userEvent.click(within(people).getByRole('option', { name: /Keanu Reeves/ }))
      await waitFor(() => expect(address()).toHaveTextContent('/people/1?credits=acting'))
    })

    it('has no People section when no name matches, or when that search fails', async () => {
      serve()
      spies.people.mockImplementation(async () => {
        throw new Error('The server could not search.')
      })
      open('/movies/1')
      await userEvent.type(searchbox(), 'bus')
      const list = await screen.findByRole('listbox', { name: 'Suggestions' })
      expect(await within(list).findByRole('option', { name: /Busboys/ })).toBeInTheDocument()
      expect(within(list).queryByRole('group', { name: 'People' })).toBeNull()
    })

    it('leaves Not available out when that search fails', async () => {
      serve()
      spies.upcoming.mockImplementation(async () => {
        throw new Error('TMDB did not answer')
      })
      open('/movies/1')
      await userEvent.type(searchbox(), 'bus')
      const list = await screen.findByRole('listbox', { name: 'Suggestions' })
      expect(await within(list).findByRole('option', { name: /Busboys/ })).toBeInTheDocument()
      await waitFor(() =>
        expect(within(list).queryByRole('group', { name: 'Not available' })).toBeNull(),
      )
    })
  })
})
