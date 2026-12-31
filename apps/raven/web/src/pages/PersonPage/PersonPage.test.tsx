import { afterEach, beforeEach, describe, expect, it, setSystemTime, spyOn } from 'bun:test'
import userEvent from '@testing-library/user-event'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import {
  ApiError,
  type FilmographyCredit,
  DEFAULT_PERSON_VIEW,
  type FilmographyEntry,
  PERSON_VIEWS,
  type PersonDetails,
  REQUEST_STATUSES,
  type TitleRequest,
  type TitleRequests,
  type PersonProfile,
} from '@raven/core'
import { Route, Routes, useLocation } from 'react-router-dom'
import { api } from '@/lib/api'
import { POSTER_SIZES } from '@/lib/posters'
import { initialsOf } from '@raven/core'
import { PersonPage } from '@/pages/PersonPage/PersonPage'
import { usePersonView } from '@/stores/personView'
import { itemSummary } from '@/test/fixtures'
import { held } from '@/test/held'
import { pollFast } from '@/test/polls'
import { sizeWindow } from '@tooling/web/viewport'
import { renderWithProviders } from '@/test/render'
import { reported } from '@/test/viewport'

const MATRIX = itemSummary({ id: 1, title: 'The Matrix', year: 1999 })
const SHOW = itemSummary({ id: 4, type: 'show', title: 'Severance', year: 2022 })

const profile = (overrides: Partial<PersonProfile> = {}): PersonProfile => ({
  imdbId: null,
  birthday: null,
  deathday: null,
  placeOfBirth: null,
  biography: null,
  knownFor: null,
  ...overrides,
})

const credit = (overrides: Partial<FilmographyCredit> = {}): FilmographyCredit => ({
  department: 'acting',
  role: null,
  episodes: null,
  isSelf: false,
  ...overrides,
})

const entry = (overrides: Partial<FilmographyEntry> = {}): FilmographyEntry => ({
  type: 'movie',
  tmdbId: '603',
  title: 'The Matrix',
  year: 1999,
  released: '1999-03-31',
  poster: null,
  credits: [credit({ role: 'Neo' })],
  item: null,
  ...overrides,
})

// Keanu's filmography, newest first as the server lists it: an undated movie, a show, a talk show and two films.
const ENTRIES: FilmographyEntry[] = [
  entry({
    tmdbId: '1000',
    title: 'John Wick: Chapter 5',
    year: null,
    released: null,
    poster: '/wick.jpg',
    credits: [credit({ role: 'John Wick' })],
  }),
  entry({
    type: 'show',
    tmdbId: '95396',
    title: 'Severance',
    year: 2022,
    released: '2022-02-18',
    credits: [
      credit({ department: 'directing', role: 'Director', episodes: 9 }),
      credit({ department: 'producing', role: 'Executive Producer', episodes: 19 }),
    ],
  }),
  entry({
    type: 'show',
    tmdbId: '59941',
    title: 'The Tonight Show',
    year: 2014,
    released: '2014-02-17',
    credits: [credit({ role: 'Self', episodes: 3, isSelf: true })],
  }),
  entry({
    tmdbId: '2000',
    title: 'Émile',
    year: 2003,
    released: '2003-05-01',
    credits: [credit({ department: 'writing', role: 'Screenplay' })],
  }),
  entry({ item: MATRIX }),
]

const person = (overrides: Partial<PersonDetails> = {}): PersonDetails => ({
  id: 7,
  tmdbId: '6384',
  name: 'Keanu Reeves',
  photoVersion: 'k1',
  profile: null,
  filmography: { state: 'unavailable' },
  credits: [],
  ...overrides,
})

const ready = (entries: FilmographyEntry[]): PersonDetails['filmography'] => ({
  state: 'ready',
  fetchedAt: '2026-10-17T00:00:00.000Z',
  entries,
})

// Where the app's address is, written out so a test can read it, on any page.
const Address = () => {
  const { pathname, search } = useLocation()
  return <output aria-label="Address">{`${pathname}${search}`}</output>
}

// Stands in for the page behind the person's, where Back should land.
const Behind = () => <p>Behind</p>

type RenderPersonProps = { route?: string; behind?: string[] }

const renderPerson = ({ route = '/people/7', behind = [] }: RenderPersonProps = {}) =>
  renderWithProviders({
    ui: (
      <>
        <Routes>
          <Route path="people/:id" element={<PersonPage />} />
          <Route path="movies/:id" element={<Behind />} />
        </Routes>
        <Address />
      </>
    ),
    route,
    behind,
  })

const address = () => screen.getByLabelText('Address')

const films = () => screen.getByRole('list', { name: 'Films' })

// A film's title, as its link reads before anything only a screen reader hears.
const titleOf = (cell: HTMLElement): string =>
  within(cell).getByRole('link').childNodes[0]?.textContent ?? ''

const titles = () => within(films()).getAllByRole('listitem').map(titleOf)

const rowOf = (title: string): HTMLElement => {
  const row = within(films())
    .getAllByRole('listitem')
    .find((cell) => titleOf(cell).startsWith(title))
  if (!row) throw new Error(`No row for ${title}`)
  return row
}

// The page's own header, apart from TMDB's mark at its foot.
const header = (): HTMLElement => {
  const found = screen.getByRole('heading', { level: 1 }).closest('header')
  if (!found) throw new Error('No header')
  return found
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('initialsOf', () => {
  it('takes the first letter of the first two words', () => {
    expect(initialsOf('Rebecca Ferguson')).toBe('RF')
    expect(initialsOf('guillermo  del Toro')).toBe('GD')
    expect(initialsOf('Zendaya')).toBe('Z')
  })
})

describe('PersonPage', () => {
  const spy = spyOn(api, 'getPerson')
  const listRequests = spyOn(api, 'listRequests')
  const requestDownload = spyOn(api, 'requestDownload')
  // The films view, which most of these read, rather than the timeline a person opens on.
  beforeEach(() => usePersonView.setState({ view: PERSON_VIEWS.films }))
  afterEach(() => {
    cleanup()
    spy.mockReset()
    listRequests.mockReset()
    requestDownload.mockReset()
    setSystemTime()
  })

  describe('who they are', () => {
    it('says when and where a living person was born and how old they are now', async () => {
      setSystemTime(new Date(2026, 9, 17, 12))
      spy.mockImplementation(async () =>
        person({
          name: 'Jenna Ortega',
          profile: profile({
            birthday: '2000-11-21',
            placeOfBirth: 'Santa Monica, California, USA',
            knownFor: 'Acting',
            imdbId: 'nm4911194',
          }),
          filmography: ready(ENTRIES),
        }),
      )
      renderPerson()
      expect(
        await screen.findByText(
          'Born November 21, 2000 in Santa Monica, California, USA · 25 years old',
        ),
      ).toBeInTheDocument()
      expect(screen.getByText('Acting · 1 title on Raven')).toBeInTheDocument()
      expect(within(header()).getByRole('link', { name: 'IMDb' })).toHaveAttribute(
        'href',
        'https://www.imdb.com/name/nm4911194/',
      )
      const tmdb = within(header()).getByRole('link', { name: 'TMDB' })
      expect(tmdb).toHaveAttribute('href', 'https://www.themoviedb.org/person/6384')
      expect(tmdb).toHaveAttribute('target', '_blank')
      expect(tmdb).toHaveAttribute('rel', 'noreferrer')
    })

    it('says when a person died and how old they were', async () => {
      spy.mockImplementation(async () =>
        person({
          name: 'Sean Connery',
          profile: profile({
            birthday: '1930-08-25',
            deathday: '2020-10-31',
            placeOfBirth: 'Edinburgh, Scotland, UK',
          }),
          filmography: ready(ENTRIES),
        }),
      )
      renderPerson()
      expect(
        await screen.findByText(
          'Born August 25, 1930 in Edinburgh, Scotland, UK · Died October 31, 2020, aged 90',
        ),
      ).toBeInTheDocument()
      expect(screen.getByText('1 title on Raven')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'IMDb' })).toBeNull()
    })

    it('counts the titles Raven holds as the films open', async () => {
      spy.mockImplementation(async () =>
        person({
          profile: profile({ knownFor: 'Acting' }),
          filmography: ready(
            ENTRIES.map((each) =>
              each.title === 'The Tonight Show' ? { ...each, item: SHOW } : each,
            ),
          ),
        }),
      )
      renderPerson()
      expect(await screen.findByText('Acting · 1 title on Raven')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('checkbox', { name: 'Show appearances as themselves' }))
      expect(screen.getByText('Acting · 1 title on Raven')).toBeInTheDocument()
    })

    it('opens a biography that four lines clip with More, and closes it with Less', async () => {
      const heights = { scrollHeight: 240, clientHeight: 104 }
      Object.entries(heights).forEach(([name, value]) =>
        Object.defineProperty(HTMLParagraphElement.prototype, name, {
          configurable: true,
          get: () => value,
        }),
      )
      try {
        spy.mockImplementation(async () =>
          person({
            profile: profile({ biography: 'Keanu Charles Reeves is a Canadian actor.' }),
            filmography: ready(ENTRIES),
          }),
        )
        renderPerson()
        const more = await screen.findByRole('button', { name: 'More' })
        expect(more).toHaveAttribute('aria-expanded', 'false')
        fireEvent.click(more)
        expect(screen.getByRole('button', { name: 'Less' })).toHaveAttribute(
          'aria-expanded',
          'true',
        )
      } finally {
        Object.keys(heights).forEach((name) =>
          Reflect.deleteProperty(HTMLParagraphElement.prototype, name),
        )
      }
    })

    it('offers no More for a biography that fits', async () => {
      spy.mockImplementation(async () =>
        person({ profile: profile({ biography: 'Short.' }), filmography: ready(ENTRIES) }),
      )
      renderPerson()
      expect(await screen.findByText('Short.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
    })
  })

  describe('the filmography', () => {
    it('lists every title but appearances as themselves, the newest first', async () => {
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson()
      await screen.findByRole('list', { name: 'Films' })
      expect(titles()).toEqual(['John Wick: Chapter 5', 'Severance', 'Émile', 'The Matrix'])
      expect(within(rowOf('John Wick')).getByText('TBA · John Wick')).toBeInTheDocument()
      expect(
        within(rowOf('Severance')).getByText('2022 · Director · Executive Producer · 19 episodes'),
      ).toBeInTheDocument()
    })

    it('requests a title raven does not hold from its row, a spinner standing in while it goes', async () => {
      const list: TitleRequests = {
        requests: [],
        budget: { limit: 10, left: 10, nextAt: null, isUnlimited: false },
        kinds: { movie: true, show: true },
      }
      listRequests.mockImplementation(async () => list)
      const answer = held<TitleRequest>()
      requestDownload.mockImplementation(() => answer.promise)
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson()
      await screen.findByRole('list', { name: 'Films' })
      const button = await within(rowOf('Severance')).findByRole('button', {
        name: 'Request Severance',
      })
      expect(within(rowOf('The Matrix')).queryByRole('button', { name: /Request/ })).toBeNull()
      fireEvent.click(button)
      const busy = await within(rowOf('Severance')).findByRole('button', { name: 'Requesting' })
      fireEvent.click(busy)
      expect(requestDownload).toHaveBeenCalledTimes(1)
      expect(requestDownload).toHaveBeenCalledWith({ type: 'show', tmdbId: '95396' })
      const made: TitleRequest = {
        type: 'show',
        tmdbId: '95396',
        title: 'Severance',
        status: REQUEST_STATUSES.downloading,
        requestedAt: '2026-11-12T10:00:00.000Z',
        isMine: true,
        isHeld: false,
        libraryItemId: null,
      }
      listRequests.mockImplementation(async () => ({ ...list, requests: [made] }))
      await act(async () => answer.answer(made))
      expect(
        await within(rowOf('Severance')).findByText('Currently downloading'),
      ).toBeInTheDocument()
      expect(within(rowOf('Severance')).queryByRole('button')).toBeNull()
    })

    it('says a row could not be requested, and offers the button again', async () => {
      listRequests.mockImplementation(async () => ({
        requests: [],
        budget: { limit: 10, left: 10, nextAt: null, isUnlimited: false },
        kinds: { movie: true, show: true },
      }))
      requestDownload.mockImplementation(async () => {
        throw new Error('Could not reach the show downloader')
      })
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson()
      await screen.findByRole('list', { name: 'Films' })
      fireEvent.click(
        await within(rowOf('Severance')).findByRole('button', { name: 'Request Severance' }),
      )
      expect(await within(rowOf('Severance')).findByRole('alert')).toHaveTextContent(
        'Request failed Could not reach the show downloader',
      )
      expect(
        within(rowOf('Severance')).getByRole('button', { name: 'Request Severance' }),
      ).toBeInTheDocument()
    })

    it('offers no button where requests of its kind are off or none are left today', async () => {
      listRequests.mockImplementation(async () => ({
        requests: [],
        budget: { limit: 10, left: 0, nextAt: '2026-11-13T10:00:00.000Z', isUnlimited: false },
        kinds: { movie: true, show: true },
      }))
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson()
      await screen.findByRole('list', { name: 'Films' })
      await waitFor(() => expect(listRequests).toHaveBeenCalled())
      expect(await within(rowOf('Severance')).findByText('Not on Raven')).toBeInTheDocument()
      expect(within(rowOf('Severance')).queryByRole('button')).toBeNull()
    })

    it("links what Raven holds to its page and the rest to TMDB's, saying which it does not", async () => {
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson()
      await screen.findByRole('list', { name: 'Films' })
      const matrix = rowOf('The Matrix')
      expect(within(matrix).getByRole('link', { name: 'The Matrix' })).toHaveAttribute(
        'href',
        '/movies/1',
      )
      expect(within(matrix).queryByText('Not on Raven')).toBeNull()
      const severance = rowOf('Severance')
      expect(within(severance).getByText('Not on Raven')).toBeInTheDocument()
      const tmdb = within(severance).getByRole('link', { name: 'Severance on TMDB' })
      expect(tmdb).toHaveAttribute('href', 'https://www.themoviedb.org/tv/95396')
      expect(tmdb).toHaveAttribute('target', '_blank')
      expect(tmdb).toHaveAttribute('rel', 'noreferrer')
      expect(within(rowOf('Émile')).getByRole('link', { name: 'Émile on TMDB' })).toHaveAttribute(
        'href',
        'https://www.themoviedb.org/movie/2000',
      )
    })

    it("shows raven's poster for its titles, TMDB's for the rest, else the first letter", async () => {
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson()
      await screen.findByRole('list', { name: 'Films' })
      await reported()
      const own = rowOf('The Matrix').querySelector('img')
      expect(own).toHaveAttribute('src', `/api/pictures/items/1/poster/${MATRIX.posterVersion}`)
      expect(own).toHaveAttribute('sizes', POSTER_SIZES.grid)
      const tmdb = rowOf('John Wick').querySelector('img')
      expect(tmdb).toHaveAttribute('src', '/api/images/poster/wick.jpg')
      expect(tmdb?.getAttribute('srcset')).toContain('/api/images/poster/wick.jpg 500w')
      expect(tmdb).toHaveAttribute('sizes', POSTER_SIZES.grid)
      // A server too old for the width picked refuses it, so the poster is asked for at its own.
      fireEvent.error(tmdb!)
      expect(tmdb).toHaveAttribute('src', '/api/images/poster/wick.jpg')
      expect(tmdb).not.toHaveAttribute('srcset')
      fireEvent.error(tmdb!)
      expect(rowOf('John Wick').querySelector('img')).toBeNull()
      expect(within(rowOf('John Wick')).getByText('J')).toBeInTheDocument()
      expect(rowOf('Severance').querySelector('img')).toBeNull()
    })

    it('counts each tab, hides one with nothing, and narrows to a tab in the address', async () => {
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson({ route: '/people/7?q=a' })
      const tabs = within(await screen.findByRole('navigation', { name: 'Credits' }))
      // Each count is seen and heard: "Directing, 1".
      ;['All, 4', 'Acting, 2', 'Directing, 1', 'Writing, 1', 'Producing, 1'].forEach((name) =>
        expect(tabs.getByRole('link', { name })).toBeInTheDocument(),
      )
      expect(tabs.getAllByRole('link').map((link) => link.textContent)).toEqual([
        'All4',
        'Acting2',
        'Directing1',
        'Writing1',
        'Producing1',
      ])
      expect(tabs.getByRole('link', { name: 'All, 4' })).toHaveAttribute('aria-current', 'page')
      const acting = tabs.getByRole('link', { name: 'Acting, 2' })
      expect(acting).toHaveAttribute('href', '/people/7?q=a&credits=acting')
      fireEvent.click(acting)
      await waitFor(() => expect(titles()).toEqual(['John Wick: Chapter 5', 'The Matrix']))
      expect(tabs.getByRole('link', { name: 'Acting, 2' })).toHaveAttribute('aria-current', 'page')
      fireEvent.click(tabs.getByRole('link', { name: 'All, 4' }))
      await waitFor(() => expect(address()).toHaveTextContent(/^\/people\/7\?q=a$/))
    })

    it('swaps tabs in place, so Back leaves the page rather than stepping through them', async () => {
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson({ behind: ['/movies/1'] })
      const tabs = within(await screen.findByRole('navigation', { name: 'Credits' }))
      fireEvent.click(tabs.getByRole('link', { name: 'Acting, 2' }))
      await waitFor(() => expect(address()).toHaveTextContent('/people/7?credits=acting'))
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      await waitFor(() => expect(address()).toHaveTextContent(/^\/movies\/1$/))
    })

    it('hides a tab with nothing on it, and lists All for an address asking for one', async () => {
      spy.mockImplementation(async () =>
        person({ filmography: ready(ENTRIES.filter((each) => each.title !== 'Severance')) }),
      )
      renderPerson({ route: '/people/7?credits=producing' })
      const tabs = within(await screen.findByRole('navigation', { name: 'Credits' }))
      expect(tabs.queryByRole('link', { name: /^Producing/ })).toBeNull()
      expect(tabs.queryByRole('link', { name: /^Directing/ })).toBeNull()
      expect(tabs.getByRole('link', { name: 'All, 3' })).toHaveAttribute('aria-current', 'page')
      expect(titles()).toEqual(['John Wick: Chapter 5', 'Émile', 'The Matrix'])
    })

    it('searches titles and roles once typing stops, accents aside', async () => {
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson()
      const box = await screen.findByRole('searchbox', { name: 'Search titles' })
      expect(box).toHaveAttribute('placeholder', 'Search titles')
      fireEvent.change(box, { target: { value: 'emile' } })
      await waitFor(() => expect(titles()).toEqual(['Émile']))
      fireEvent.change(box, { target: { value: 'neo' } })
      fireEvent.keyDown(box, { key: 'Enter' })
      expect(titles()).toEqual(['The Matrix'])
      await waitFor(() => expect(address()).toHaveTextContent('/people/7?q=neo'))
      fireEvent.change(box, { target: { value: 'Speed' } })
      fireEvent.keyDown(box, { key: 'Enter' })
      expect(screen.getByText('No titles match "Speed".')).toBeInTheDocument()
      expect(screen.queryByRole('list', { name: 'Films' })).toBeNull()
    })

    it('shows appearances as themselves only once asked to', async () => {
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson()
      const toggle = await screen.findByRole('checkbox', { name: 'Show appearances as themselves' })
      expect(toggle).not.toBeChecked()
      expect(titles()).not.toContain('The Tonight Show')
      fireEvent.click(toggle)
      expect(titles()).toContain('The Tonight Show')
      expect(
        within(rowOf('The Tonight Show')).getByText('2014 · Self · 3 episodes'),
      ).toBeInTheDocument()
      expect(
        within(screen.getByRole('navigation', { name: 'Credits' })).getByRole('link', {
          name: 'Acting, 3',
        }),
      ).toBeInTheDocument()
    })

    it('offers the toggle for a self credit beside other work on a title', async () => {
      spy.mockImplementation(async () =>
        person({
          filmography: ready([
            entry({
              credits: [
                credit({ role: 'Self', isSelf: true }),
                credit({ department: 'producing', role: 'Executive Producer' }),
              ],
            }),
          ]),
        }),
      )
      renderPerson()
      expect(
        await screen.findByRole('checkbox', { name: 'Show appearances as themselves' }),
      ).toBeInTheDocument()
      expect(within(rowOf('The Matrix')).getByText('1999 · Executive Producer')).toBeInTheDocument()
    })

    it('shows someone with nothing but appearances as themselves, with no toggle', async () => {
      spy.mockImplementation(async () =>
        person({
          filmography: ready([
            entry({ item: MATRIX, credits: [credit({ role: 'Host', isSelf: true })] }),
          ]),
        }),
      )
      renderPerson()
      await screen.findByRole('list', { name: 'Films' })
      expect(titles()).toEqual(['The Matrix'])
      expect(screen.queryByRole('checkbox')).toBeNull()
      expect(screen.getByText('1 title on Raven')).toBeInTheDocument()
    })

    it('sorts by year, by title and by whether Raven holds it, through a search too', async () => {
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson()
      await screen.findByRole('list', { name: 'Films' })
      const sortBy = (name: string) =>
        userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), name)
      await sortBy('Oldest first')
      expect(titles()).toEqual(['The Matrix', 'Émile', 'Severance', 'John Wick: Chapter 5'])
      await sortBy('On Raven first')
      expect(titles()[0]).toBe('The Matrix')
      await sortBy('Title')
      const byTitle = ['Émile', 'John Wick: Chapter 5', 'The Matrix', 'Severance']
      expect(titles()).toEqual(byTitle)
      const box = screen.getByRole('searchbox', { name: 'Search titles' })
      fireEvent.change(box, { target: { value: 'Speed' } })
      fireEvent.keyDown(box, { key: 'Enter' })
      expect(screen.queryByRole('list', { name: 'Films' })).toBeNull()
      fireEvent.change(box, { target: { value: '' } })
      fireEvent.keyDown(box, { key: 'Enter' })
      expect(titles()).toEqual(byTitle)
    })

    it('gives someone with one kind of work no tabs', async () => {
      spy.mockImplementation(async () => person({ filmography: ready([entry()]) }))
      renderPerson()
      await screen.findByRole('list', { name: 'Films' })
      expect(screen.queryByRole('navigation', { name: 'Credits' })).toBeNull()
    })

    it('draws the rows again only once the search settles, not on each keystroke', async () => {
      const posters = spyOn(api, 'tmdbPosterSources')
      try {
        spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
        renderPerson()
        await screen.findByRole('list', { name: 'Films' })
        const drawn = posters.mock.calls.length
        expect(drawn).toBeGreaterThan(0)
        const box = screen.getByRole('searchbox', { name: 'Search titles' })
        fireEvent.change(box, { target: { value: 'w' } })
        fireEvent.change(box, { target: { value: 'wi' } })
        expect(posters.mock.calls.length).toBe(drawn)
        await waitFor(() => expect(titles()).toEqual(['John Wick: Chapter 5']))
        expect(posters.mock.calls.length).toBeGreaterThan(drawn)
      } finally {
        posters.mockRestore()
      }
    })

    it('counts no episodes where TMDB counts 0', async () => {
      spy.mockImplementation(async () =>
        person({
          filmography: ready([
            entry({
              type: 'show',
              title: 'Speed Racer',
              credits: [credit({ role: 'Racer', episodes: 0 })],
            }),
          ]),
        }),
      )
      renderPerson()
      await screen.findByRole('list', { name: 'Films' })
      expect(within(rowOf('Speed Racer')).getByText('1999 · Racer')).toBeInTheDocument()
      expect(within(rowOf('Speed Racer')).queryByText(/episode/)).toBeNull()
    })

    it('says when TMDB lists nothing for them', async () => {
      spy.mockImplementation(async () => person({ filmography: ready([]) }))
      renderPerson({ route: '/people/7?q=matrix' })
      expect(await screen.findByText('TMDB lists no titles for Keanu Reeves.')).toBeInTheDocument()
      expect(screen.queryByRole('searchbox')).toBeNull()
    })
  })

  describe('the career timeline', () => {
    beforeEach(() => usePersonView.setState({ view: DEFAULT_PERSON_VIEW }))
    afterEach(() => sizeWindow({ width: 1280, height: 800 }))

    const BOTH = entry({
      tmdbId: '3000',
      title: 'Man of Tai Chi',
      year: 2013,
      released: '2013-07-05',
      credits: [
        credit({ role: 'Donaka Mark' }),
        credit({ department: 'directing', role: 'Director' }),
      ],
    })
    const CAREER = [...ENTRIES.slice(0, 3), BOTH, ...ENTRIES.slice(3)]

    it('opens on the timeline, the oldest first, with what they directed told from what they acted in', async () => {
      sizeWindow({ width: 1280, height: 800 })
      spy.mockImplementation(async () => person({ filmography: ready(CAREER) }))
      renderPerson()
      const line = await screen.findByRole('list', { name: 'Career timeline' })
      const columns = within(line).getAllByRole('listitem')
      expect(columns.map(titleOf)).toEqual([
        'The Matrix',
        'Émile',
        'Man of Tai Chi',
        'Severance',
        'John Wick: Chapter 5',
      ])
      expect(
        columns.map((column) => within(column).getByText(/^(\d{4}|TBA)$/).textContent),
      ).toEqual(['1999', '2003', '2013', '2022', 'TBA'])
      expect(within(columns[0]!).getByText('as Neo')).toBeInTheDocument()
      expect(within(columns[2]!).getByText('Directed')).toBeInTheDocument()
      expect(within(columns[2]!).getByText('as Donaka Mark')).toBeInTheDocument()
      expect(
        screen.getByText('Above the line: Behind the camera. Below it: Acted in.'),
      ).toBeInTheDocument()
      expect(within(columns[0]!).getByRole('link', { name: 'The Matrix' })).toHaveAttribute(
        'href',
        '/movies/1',
      )
    })

    it('shows an actor who directed nothing a timeline with no sides to explain', async () => {
      sizeWindow({ width: 1280, height: 800 })
      spy.mockImplementation(async () => person({ filmography: ready([entry()]) }))
      renderPerson()
      const line = await screen.findByRole('list', { name: 'Career timeline' })
      expect(within(line).getByText('as Neo')).toBeInTheDocument()
      expect(screen.queryByText(/Above the line/)).toBeNull()
    })

    it('lists the career down a phone by decade, the newest first, with what they did on each', async () => {
      sizeWindow({ width: 390, height: 844 })
      spy.mockImplementation(async () => person({ filmography: ready(CAREER) }))
      renderPerson()
      const tens = await screen.findByRole('region', { name: '2010s' })
      expect(within(tens).getByText('Directed')).toBeInTheDocument()
      expect(within(tens).getByText('Acted')).toBeInTheDocument()
      expect(within(tens).getByText('as Donaka Mark')).toBeInTheDocument()
      expect(
        screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
      ).toEqual(['TBA', '2020s', '2010s', '2000s', '1990s'])
      expect(
        within(screen.getByRole('region', { name: '2020s' })).getByText('Behind the camera only'),
      ).toBeInTheDocument()
    })

    it('switches to the films, on the work their name was pressed for, and back', async () => {
      spy.mockImplementation(async () => person({ filmography: ready(CAREER) }))
      renderPerson({ route: '/people/7?credits=directing' })
      const timeline = await screen.findByRole('button', { name: 'Timeline' })
      expect(timeline).toHaveAttribute('aria-pressed', 'true')
      fireEvent.click(screen.getByRole('button', { name: 'Films' }))
      expect(titles()).toEqual(['Severance', 'Man of Tai Chi'])
      expect(usePersonView.getState().view).toBe(PERSON_VIEWS.films)
      fireEvent.click(screen.getByRole('button', { name: 'Timeline' }))
      expect(screen.queryByRole('list', { name: 'Films' })).toBeNull()
    })

    it('offers no switch where TMDB lists nothing for them', async () => {
      spy.mockImplementation(async () => person({ filmography: ready([]) }))
      renderPerson()
      expect(await screen.findByText('TMDB lists no titles for Keanu Reeves.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Timeline' })).toBeNull()
    })
  })

  describe('while the filmography is on its way', () => {
    it('stands rows in for it, labelled, under the credits raven holds', async () => {
      spy.mockImplementation(async () =>
        person({
          filmography: { state: 'pending' },
          credits: [{ item: MATRIX, job: 'cast', role: 'Neo' }],
        }),
      )
      renderPerson()
      expect(await screen.findByText("Fetching Keanu Reeves's filmography")).toBeInTheDocument()
      expect(screen.getByText('In your libraries · 1 credit')).toBeInTheDocument()
      expect(screen.queryByRole('list', { name: 'Films' })).toBeNull()
    })

    it('asks again one ask at a time, and stops once it is in', async () => {
      pollFast()
      const second = held<PersonDetails>()
      spy.mockImplementationOnce(async () => person({ filmography: { state: 'pending' } }))
      spy.mockImplementationOnce(() => second.promise)
      spy.mockImplementation(async () => person({ filmography: ready(ENTRIES) }))
      renderPerson()
      await screen.findByText("Fetching Keanu Reeves's filmography")
      await waitFor(() => expect(spy).toHaveBeenCalledTimes(2))
      // A poll comes round every 15 ms here; none starts while the second ask is out.
      await wait(100)
      expect(spy).toHaveBeenCalledTimes(2)
      await act(async () => second.answer(person({ filmography: { state: 'pending' } })))
      await screen.findByRole('list', { name: 'Films' })
      expect(spy).toHaveBeenCalledTimes(3)
      await wait(100)
      expect(spy).toHaveBeenCalledTimes(3)
    })
  })

  it('keeps the page up through an ask that fails while it waits, and asks again', async () => {
    pollFast()
    spy.mockImplementationOnce(async () => person({ filmography: { state: 'pending' } }))
    spy.mockImplementationOnce(async () => {
      throw new ApiError({ status: 502, message: 'Bad gateway' })
    })
    const third = held<PersonDetails>()
    spy.mockImplementationOnce(() => third.promise)
    renderPerson()
    await screen.findByText("Fetching Keanu Reeves's filmography")
    // The failed ask has settled once the next one is out.
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(3))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText("Fetching Keanu Reeves's filmography")).toBeInTheDocument()
    await act(async () => third.answer(person({ filmography: ready(ENTRIES) })))
    expect(await screen.findByRole('list', { name: 'Films' })).toBeInTheDocument()
  })

  describe('when TMDB has no filmography to give', () => {
    it("says so, then lists what raven holds of a person's, grouped by job, and asks no more", async () => {
      pollFast()
      spy.mockImplementation(async () =>
        person({
          credits: [
            { item: MATRIX, job: 'cast', role: 'Neo' },
            { item: SHOW, job: 'director', role: 'Director' },
          ],
        }),
      )
      renderPerson()
      expect(
        await screen.findByText('TMDB could not be reached, so this lists only what raven holds.'),
      ).toBeInTheDocument()
      const acting = screen.getByRole('region', { name: 'Acting' })
      expect(within(acting).getByRole('link', { name: /The Matrix/ })).toHaveAttribute(
        'href',
        '/movies/1',
      )
      expect(within(acting).getByText('Neo')).toBeInTheDocument()
      const directing = screen.getByRole('region', { name: 'Directing' })
      expect(within(directing).getByRole('link', { name: /Severance/ })).toHaveAttribute(
        'href',
        '/shows/4',
      )
      const poster = acting.querySelector('img')
      expect(poster).toHaveAttribute('src', `/api/pictures/items/1/poster/${MATRIX.posterVersion}`)
      expect(poster?.getAttribute('srcset')?.split(', ')).toEqual([
        `/api/pictures/items/1/poster/${MATRIX.posterVersion}?w=185 185w`,
        `/api/pictures/items/1/poster/${MATRIX.posterVersion}?w=342 342w`,
        `/api/pictures/items/1/poster/${MATRIX.posterVersion} 500w`,
        `/api/pictures/items/1/poster/${MATRIX.posterVersion}?w=780 780w`,
      ])
      expect(poster).toHaveAttribute('sizes', POSTER_SIZES.grid)
      expect(screen.queryByRole('list', { name: 'Films' })).toBeNull()
      await wait(100)
      expect(spy).toHaveBeenCalledTimes(1)
    })

    it("counts their credits over their name, and each group's titles by its heading", async () => {
      spy.mockImplementation(async () =>
        person({
          credits: [
            { item: MATRIX, job: 'cast', role: 'Neo' },
            { item: SHOW, job: 'guest', role: 'Himself' },
            { item: SHOW, job: 'director', role: 'Director' },
          ],
        }),
      )
      renderPerson()
      expect(await screen.findByText('In your libraries · 3 credits')).toBeInTheDocument()
      expect(
        within(screen.getByRole('region', { name: 'Acting' })).getByText('2 titles'),
      ).toBeInTheDocument()
      expect(
        within(screen.getByRole('region', { name: 'Directing' })).getByText('1 title'),
      ).toBeInTheDocument()
    })

    it('shows their initials where they have no photo, and says when nothing credits them', async () => {
      spy.mockImplementation(async () =>
        person({ id: 8, tmdbId: '800', name: 'Bertha Navarro', photoVersion: null }),
      )
      const { container } = renderPerson({ route: '/people/8' })
      expect(
        await screen.findByText('Nothing in raven credits Bertha Navarro yet.'),
      ).toBeInTheDocument()
      expect(screen.getByText('BN')).toHaveAttribute('aria-hidden', 'true')
      expect(container.querySelector('header img')).toBeNull()
      expect(screen.queryByText(/In your libraries/)).toBeNull()
    })
  })

  it('steps back to the page it came from, else links home', async () => {
    spy.mockImplementation(async () => person({ photoVersion: null }))
    renderPerson({ behind: ['/movies/1'] })
    await screen.findByRole('heading', { level: 1, name: 'Keanu Reeves' })
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()
    // Beside it, a phone's Home button.
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
    cleanup()
    renderPerson()
    await screen.findByRole('heading', { level: 1, name: 'Keanu Reeves' })
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
  })
})
