import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StudiosPage } from '@/pages/StudiosPage/StudiosPage'
import { api } from '@/lib/api'
import { useStudioSort } from '@/stores/studioSort'
import { studio } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

const STUDIOS = [
  studio({ key: 'a24', name: 'A24', shows: 0, movies: 9 }),
  studio({ key: 'hulu', name: 'Hulu', shows: 4, movies: 0 }),
  studio({ key: 'netflix', name: 'Netflix', shows: 38, movies: 14 }),
]

const initialSort = useStudioSort.getInitialState()

const wall = () =>
  within(screen.getByRole('region', { name: 'Studios' }))
    .getAllByRole('listitem')
    .map((tile) => within(tile).getByRole('img').getAttribute('alt'))

describe('StudiosPage', () => {
  const list = spyOn(api, 'listStudios')

  beforeEach(() => {
    list.mockImplementation(async () => STUDIOS)
  })

  afterEach(() => {
    cleanup()
    list.mockReset()
    window.localStorage.clear()
    useStudioSort.setState(initialSort, true)
  })

  it('lays every studio out with what it holds, the most titles first, each opening its page', async () => {
    renderWithProviders({ ui: <StudiosPage />, route: '/studios' })
    const netflix = await screen.findByRole('link', { name: 'Netflix 38 shows and 14 movies' })
    expect(netflix).toHaveAttribute('href', '/studios/netflix')
    expect(netflix.style.getPropertyValue('--studio-tint')).toBe('#6b0d12')
    expect(wall()).toEqual(['Netflix', 'A24', 'Hulu'])
  })

  it('puts them in order by name, either way', async () => {
    renderWithProviders({ ui: <StudiosPage />, route: '/studios' })
    await screen.findByRole('link', { name: /Netflix/ })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Name')
    expect(wall()).toEqual(['A24', 'Hulu', 'Netflix'])
    await userEvent.click(screen.getByRole('button', { name: /A to Z/ }))
    expect(wall()).toEqual(['Netflix', 'Hulu', 'A24'])
  })

  it("orders them from a phone's Sort menu too", async () => {
    renderWithProviders({ ui: <StudiosPage />, route: '/studios' })
    await screen.findByRole('link', { name: /Netflix/ })
    await userEvent.click(screen.getByRole('button', { name: 'Sort and order' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Name' }))
    expect(wall()).toEqual(['A24', 'Hulu', 'Netflix'])
  })

  it('finds a studio by name, and offers the whole wall back when none matches', async () => {
    renderWithProviders({ ui: <StudiosPage />, route: '/studios' })
    await screen.findByRole('link', { name: /Netflix/ })
    const search = screen.getByRole('searchbox', { name: 'Search studios' })
    await userEvent.type(search, 'hul')
    await waitFor(() => expect(wall()).toEqual(['Hulu']))
    await userEvent.type(search, 'x')
    expect(await screen.findByText('No studio here matches "hulx".')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    await waitFor(() => expect(wall()).toHaveLength(3))
  })

  it('says when there are none yet', async () => {
    list.mockImplementation(async () => [])
    renderWithProviders({ ui: <StudiosPage />, route: '/studios' })
    expect(await screen.findByText(/No studios yet/)).toBeInTheDocument()
  })
})
