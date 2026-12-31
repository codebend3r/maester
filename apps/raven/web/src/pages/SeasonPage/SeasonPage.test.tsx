import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { usePlayerPrefs } from '@raven/ui/headless'
import { ITEM_TYPES, type ItemDetails } from '@raven/core'
import { Route, Routes, useParams } from 'react-router-dom'
import { api } from '@/lib/api'
import { ravenPlayer } from '@/lib/ravenPlayer'
import { SeasonPage } from '@/pages/SeasonPage/SeasonPage'
import { renderWithProviders } from '@/test/render'
import { EPISODE_ONE, EPISODE_TWO, SEASON_ONE, SEVERANCE } from '@/test/tv'

const Watching = () => <p>Watching {useParams().id}</p>

describe('SeasonPage', () => {
  const spies = { item: spyOn(api, 'getItem'), random: spyOn(api, 'shuffleEpisodes') }

  const open = (route = '/shows/4/seasons/1') => {
    spies.item.mockImplementation(async (id) => {
      if (id === 4) return SEVERANCE
      if (id === 5) return SEASON_ONE
      throw new Error(`no item ${id}`)
    })
    renderWithProviders({
      ui: (
        <Routes>
          <Route path="shows/:id/seasons/:number" element={<SeasonPage />} />
          <Route path="watch/:id" element={<Watching />} />
        </Routes>
      ),
      route,
    })
  }

  afterEach(() => {
    spies.item.mockReset()
    spies.random.mockReset()
  })

  it('lists the episodes on disk in order, each with its air date, length and Play', async () => {
    open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Season 1' })).toBeInTheDocument()
    expect(screen.getByText('2 episodes')).toBeInTheDocument()
    const list = within(await screen.findByRole('region', { name: 'Episodes' })).getByRole('list')
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(
      within(rows[0] ?? list).getByRole('link', { name: 'Good News About Hell' }),
    ).toHaveAttribute('href', `/episodes/6?library=${EPISODE_TWO.libraryId}`)
    expect(await within(rows[0] ?? list).findByText(/18 Feb 2022|Feb 18, 2022/)).toBeInTheDocument()
    expect(within(rows[0] ?? list).getByText('57m')).toBeInTheDocument()
    expect(within(rows[1] ?? list).getByRole('link', { name: 'Play Half Loop' })).toHaveAttribute(
      'href',
      '/watch/13',
    )
    expect(within(rows[1] ?? list).getByText('Partly watched')).toBeInTheDocument()
  })

  it('opens Edit images for the season, with its posters alone, from its button and from its poster', async () => {
    const images = spyOn(api, 'getItemImages').mockImplementation(async () => ({
      poster: [],
      backdrop: [],
      logo: [],
    }))
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit images' }))
    expect(await screen.findByRole('tab', { name: /Poster/ })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Backdrop/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await userEvent.click(screen.getByRole('button', { name: 'Edit images for Season 1' }))
    expect(await screen.findByRole('heading', { name: 'Edit images' })).toBeInTheDocument()
    expect(images).toHaveBeenCalled()
    images.mockRestore()
  })

  it('plays a random episode of the season, or of the whole show, on Shuffle', async () => {
    spies.random.mockImplementation(async (id) => (id === 5 ? [EPISODE_ONE] : [EPISODE_TWO]))
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Shuffle season' }))
    expect(await screen.findByText('Watching 12')).toBeInTheDocument()
    cleanup()
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Shuffle show' }))
    expect(await screen.findByText('Watching 13')).toBeInTheDocument()
    expect(spies.random.mock.calls).toEqual([[5], [4]])
  })

  it('shows every row from the season alone, asking for no episode', async () => {
    open()
    const list = within(await screen.findByRole('region', { name: 'Episodes' })).getByRole('list')
    const [first] = within(list).getAllByRole('listitem')
    expect(
      within(first ?? list).getByText('Good News About Hell is an episode.'),
    ).toBeInTheDocument()
    const still = first?.querySelector('img')
    expect(still?.getAttribute('src')).toContain('/still/still1')
    expect(still?.getAttribute('srcset')).toEndWith('/still/still1?w=1280 1280w')
    expect(spies.item.mock.calls.map(([id]) => id).toSorted()).toEqual([4, 5])
  })

  it('is not found for a season the show has no files of', async () => {
    open('/shows/4/seasons/3')
    expect(
      await screen.findByRole('heading', { name: 'Nothing lives at this address' }),
    ).toBeInTheDocument()
  })

  const withWatched = (watched: boolean[]): ItemDetails => ({
    ...SEASON_ONE,
    children: SEASON_ONE.children.map((child, index) =>
      child.type === ITEM_TYPES.episode ? { ...child, watched: watched[index] ?? false } : child,
    ),
  })

  const openWith = (season: ItemDetails) => {
    spies.item.mockImplementation(async (id) => {
      if (id === 4) return SEVERANCE
      if (id === 5) return season
      throw new Error(`no item ${id}`)
    })
    renderWithProviders({
      ui: (
        <Routes>
          <Route path="shows/:id/seasons/:number" element={<SeasonPage />} />
        </Routes>
      ),
      route: '/shows/4/seasons/1',
    })
  }

  it('plays the first episode not yet watched, and says how many are', async () => {
    openWith(withWatched([true, false]))
    expect(await screen.findByRole('link', { name: 'Play S01E02' })).toHaveAttribute(
      'href',
      '/watch/13',
    )
    expect(screen.getAllByText('1 of 2 watched')).toHaveLength(2)
    expect(screen.getByText('E2')).toBeInTheDocument()
  })

  it('plays all from the first episode, however much is watched', async () => {
    openWith(withWatched([true, false]))
    expect(await screen.findByRole('link', { name: 'Play all' })).toHaveAttribute(
      'href',
      '/watch/12',
    )
  })

  it('offers no Play once every episode is watched', async () => {
    openWith(withWatched([true, true]))
    expect(await screen.findAllByText('2 of 2 watched')).toHaveLength(2)
    expect(screen.queryByRole('link', { name: /^Play S/ })).toBeNull()
  })

  it('reads as partly pressed when some episodes are watched', async () => {
    openWith(withWatched([true, false]))
    expect(await screen.findByRole('button', { name: 'Watched' })).toHaveAttribute(
      'aria-pressed',
      'mixed',
    )
  })

  it('marks the whole season watched from a partly watched one, then unwatched', async () => {
    const calls: unknown[] = []
    const set = spyOn(api, 'setWatched').mockImplementation(async (input) => {
      calls.push(input)
    })
    openWith(withWatched([true, false]))
    await userEvent.click(await screen.findByRole('button', { name: 'Watched' }))
    cleanup()
    openWith(withWatched([true, true]))
    await userEvent.click(await screen.findByRole('button', { name: 'Watched' }))
    set.mockRestore()
    const targets = [{ kind: 'item', id: 5, libraryId: null }]
    expect(calls).toEqual([
      { watched: true, targets },
      { watched: false, targets },
    ])
  })

  it('gives each episode row its own toggle, sending that episode', async () => {
    const calls: unknown[] = []
    const set = spyOn(api, 'setWatched').mockImplementation(async (input) => {
      calls.push(input)
    })
    openWith(withWatched([true, false]))
    const first = await screen.findByRole('button', { name: 'Watched Good News About Hell' })
    const second = screen.getByRole('button', { name: 'Watched Half Loop' })
    expect(first).toHaveAttribute('aria-pressed', 'true')
    expect(second).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(second)
    await userEvent.click(first)
    set.mockRestore()
    expect(calls).toEqual([
      { watched: true, targets: [{ kind: 'item', id: 7, libraryId: null }] },
      { watched: false, targets: [{ kind: 'item', id: 6, libraryId: null }] },
    ])
  })

  it('draws the check on a watched episode’s still', async () => {
    openWith(withWatched([true, false]))
    const list = within(await screen.findByRole('region', { name: 'Episodes' })).getByRole('list')
    const [first, second] = within(list).getAllByRole('listitem')
    expect(first?.querySelector('a[aria-hidden] svg')).not.toBeNull()
    expect(second?.querySelector('a[aria-hidden] svg')).toBeNull()
  })

  it('selects its episode rows from a Select button, and marks them by item', async () => {
    const calls: unknown[] = []
    const set = spyOn(api, 'setWatched').mockImplementation(async (input) => {
      calls.push(input)
    })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Select' }))
    expect(screen.queryByRole('link', { name: 'Play Half Loop' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Watched Half Loop' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Good News About Hell' }))
    expect(screen.queryByText('Good News About Hell is an episode.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Half Loop' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mark watched' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    set.mockRestore()
    expect(calls).toEqual([
      {
        watched: true,
        targets: [
          { kind: 'item', id: 6, libraryId: null },
          { kind: 'item', id: 7, libraryId: null },
        ],
      },
    ])
  })

  describe('Download to Raven', () => {
    const handoff = spyOn(ravenPlayer, 'open').mockImplementation(() => {})

    afterEach(() => {
      handoff.mockClear()
    })

    it('is left out while this browser does not open videos in Raven', async () => {
      open()
      await screen.findByRole('heading', { name: 'Season 1' })
      expect(screen.queryByRole('button', { name: 'Download to Raven' })).toBeNull()
    })

    it('hands the season to Raven', async () => {
      usePlayerPrefs.setState({ opensInRavenPlayer: true })
      open()
      await userEvent.click(await screen.findByRole('button', { name: 'Download to Raven' }))
      expect(handoff).toHaveBeenCalledTimes(1)
      expect(handoff).toHaveBeenCalledWith(
        `raven://download?server=${encodeURIComponent(window.location.origin)}&item=5`,
      )
    })
  })
})
