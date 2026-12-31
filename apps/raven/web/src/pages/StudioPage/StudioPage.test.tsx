import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { STUDIO_PATHS, type StudioTitles } from '@raven/core'
import { Route, Routes, useLocation } from 'react-router-dom'
import { StudioShell } from '@/components/StudioShell/StudioShell'
import { api } from '@/lib/api'
import { useStudioBehind } from '@/lib/studioVisit'
import { LibraryStudioPage, StudioPage } from '@/pages/StudioPage/StudioPage'
import { StudiosPage } from '@/pages/StudiosPage/StudiosPage'
import { itemSummary, library, matchedMovie, showEntry, studio } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'
import { WatchProbe } from '@/test/watchProbe'

const NETFLIX = studio({ shows: 3, movies: 3 })
const HULU = studio({ key: 'hulu', name: 'Hulu', tint: null, shows: 2, movies: 2 })
const A24 = studio({ key: 'a24', name: 'A24', shows: 0, movies: 1 })

const MOVIE = matchedMovie({
  id: 7,
  title: 'The Irishman',
  item: itemSummary({ id: 70, title: 'The Irishman', year: 2019, backdropVersion: 'b7' }),
})

const titlesOf = (overrides: Partial<StudioTitles> = {}): StudioTitles => ({
  studio: NETFLIX,
  shows: [showEntry()],
  movies: [MOVIE],
  ...overrides,
})

// Where the app is, and the studio the page was opened from.
const Probe = () => {
  const { pathname } = useLocation()
  const behind = useStudioBehind()
  return <p>{`at ${pathname} from ${behind?.name ?? 'nowhere'}`}</p>
}

describe('StudioPage', () => {
  const spies = {
    list: spyOn(api, 'listStudios'),
    get: spyOn(api, 'getStudio'),
    listOfLibrary: spyOn(api, 'listLibraryStudios'),
    getOfLibrary: spyOn(api, 'getLibraryStudio'),
    library: spyOn(api, 'getLibrary'),
    lock: spyOn(api, 'getLock'),
  }

  beforeEach(() => {
    const studios = [NETFLIX, HULU, A24]
    spies.list.mockImplementation(async () => studios)
    spies.listOfLibrary.mockImplementation(async () => studios)
    spies.get.mockImplementation(async (key) =>
      titlesOf({ studio: studios.find((one) => one.key === key) ?? NETFLIX }),
    )
    spies.getOfLibrary.mockImplementation(async () => titlesOf())
    spies.library.mockImplementation(async () => library({ id: 2, name: 'Films' }))
  })

  afterEach(() => Object.values(spies).forEach((spy) => spy.mockReset()))

  type OpenProps = { route?: string; behind?: string[] }

  const open = ({ route = '/studios/netflix', behind }: OpenProps = {}) =>
    renderWithProviders({
      ui: (
        <Routes>
          <Route element={<StudioShell />}>
            <Route path={STUDIO_PATHS.studio} element={<StudioPage />} />
            <Route path={STUDIO_PATHS.libraryStudio} element={<LibraryStudioPage />} />
          </Route>
          <Route path={STUDIO_PATHS.all} element={<StudiosPage />} />
          <Route path="watch/:id" element={<WatchProbe />} />
          <Route path="*" element={<Probe />} />
        </Routes>
      ),
      route,
      behind,
    })

  const studioNamed = (name: string) => screen.findByRole('heading', { level: 1, name })

  it('wears its logo and its colour over its shows and its movies', async () => {
    open()
    const heading = await studioNamed('Netflix')
    const shows = await screen.findByRole('region', { name: 'Shows' })
    expect(within(shows).getByRole('link', { name: 'Severance' })).toHaveAttribute(
      'href',
      '/shows/4',
    )
    const movies = screen.getByRole('region', { name: 'Movies' })
    expect(within(movies).getAllByRole('link', { name: /The Irishman/ }).length).toBeGreaterThan(0)
    expect(screen.getByText('3 shows and 3 movies')).toBeInTheDocument()
    const tinted = heading.closest<HTMLElement>('[style*="--studio-tint"]')
    expect(tinted?.style.getPropertyValue('--studio-tint')).toBe('#6b0d12')
    expect(document.querySelector('img[src*="/70/backdrop/b7"]')).not.toBeNull()
  })

  it('stands posters behind the logo of a studio with no backdrop', async () => {
    spies.get.mockImplementation(async () =>
      titlesOf({
        movies: [{ ...MOVIE, item: itemSummary({ id: 70, posterVersion: 'p7' }) }],
        shows: [],
      }),
    )
    open()
    await screen.findByRole('region', { name: 'Movies' })
    expect(document.querySelector('[aria-hidden] img[src*="/70/poster/p7"]')).toHaveAttribute(
      'srcset',
      expect.stringContaining('?w=780 780w'),
    )
    expect(screen.queryByRole('region', { name: 'Shows' })).toBeNull()
  })

  it('tells the page of a title it opens which studio it came from', async () => {
    open()
    const shows = await screen.findByRole('region', { name: 'Shows' })
    await userEvent.click(within(shows).getByRole('link', { name: 'Severance' }))
    expect(await screen.findByText('at /shows/4 from Netflix')).toBeInTheDocument()
  })

  it('plays something of the studio', async () => {
    spies.get.mockImplementation(async () => titlesOf({ shows: [] }))
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Play something' }))
    expect(await screen.findByText(/^Playing 7/)).toBeInTheDocument()
  })

  it('has nothing to play of a studio whose shows are all watched', async () => {
    spies.get.mockImplementation(async () =>
      titlesOf({ shows: [showEntry({ next: null })], movies: [] }),
    )
    open()
    await screen.findByRole('region', { name: 'Shows' })
    expect(screen.queryByRole('button', { name: 'Play something' })).toBeNull()
  })

  it("steps to the studios either side in the wall's order by link, by arrow key and by swipe, wrapping round", async () => {
    open()
    await userEvent.click(await screen.findByRole('link', { name: 'Next studio, Hulu' }))
    const heading = await studioNamed('Hulu')
    await userEvent.keyboard('{ArrowRight}')
    await studioNamed('A24')
    await userEvent.keyboard('{ArrowRight}')
    await studioNamed('Netflix')
    await userEvent.keyboard('{ArrowLeft}')
    await studioNamed('A24')
    expect(heading).not.toBeInTheDocument()
    type SwipeProps = { from: number; to: number; down?: number }
    const swipe = ({ from, to, down = 0 }: SwipeProps) => {
      const logo = screen.getByRole('heading', { level: 1 })
      fireEvent.touchStart(logo, { touches: [{ clientX: from, clientY: 0 }] })
      fireEvent.touchEnd(logo, { changedTouches: [{ clientX: to, clientY: down }] })
    }
    swipe({ from: 100, to: 300 })
    await studioNamed('Hulu')
    swipe({ from: 300, to: 200, down: 400 })
    swipe({ from: 300, to: 280 })
    await studioNamed('Hulu')
  })

  it('marks the open studio in the strip at its foot', async () => {
    open()
    const strip = await screen.findByRole('navigation', { name: 'Studios' })
    expect(within(strip).getByRole('link', { name: 'Netflix' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(strip).getByRole('link', { name: 'Hulu' })).not.toHaveAttribute('aria-current')
  })

  it('goes back to the wall it was opened from however many studios it stepped through, and Close leaves both', async () => {
    open({ route: '/studios', behind: ['/favourites'] })
    const enter = async () =>
      userEvent.click(await screen.findByRole('link', { name: /^Netflix 3 shows/ }))
    await enter()
    await studioNamed('Netflix')
    await userEvent.keyboard('{ArrowRight}')
    await studioNamed('Hulu')
    await userEvent.click(screen.getByRole('button', { name: 'All studios' }))
    await enter()
    await studioNamed('Netflix')
    await userEvent.keyboard('{Escape}')
    await enter()
    await studioNamed('Netflix')
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(await screen.findByText('at /favourites from nowhere')).toBeInTheDocument()
  })

  it('opened straight from its address, has All studios lead to the wall and Close to Home', async () => {
    const { unmount } = open()
    await studioNamed('Netflix')
    await userEvent.click(screen.getByRole('button', { name: 'All studios' }))
    expect(await screen.findByRole('heading', { name: 'Studios' })).toBeInTheDocument()
    unmount()
    open()
    await studioNamed('Netflix')
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(await screen.findByText('at / from nowhere')).toBeInTheDocument()
  })

  it("shows one library's titles alone under that library, and closes to it", async () => {
    open({ route: '/libraries/2/studios/netflix' })
    await screen.findByRole('region', { name: 'Shows' })
    expect(spies.getOfLibrary).toHaveBeenCalledWith({ libraryId: 2, key: 'netflix' })
    expect(spies.get).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Next studio, Hulu' })).toHaveAttribute(
      'href',
      '/libraries/2/studios/hulu',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(await screen.findByText('at /libraries/2 from nowhere')).toBeInTheDocument()
  })

  it('waits for the PIN of a locked library, with the ways off still there', async () => {
    spies.library.mockImplementation(async () =>
      library({ id: 2, settings: { ...library().settings, locked: true } }),
    )
    spies.lock.mockImplementation(async () => ({ available: true, unlocked: false }))
    open({ route: '/libraries/2/studios/netflix' })
    expect(await screen.findByRole('region', { name: 'Locked' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
    expect(spies.getOfLibrary).not.toHaveBeenCalled()
  })
})
