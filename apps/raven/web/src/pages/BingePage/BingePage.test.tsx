import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError, ITEM_TYPES, type ItemDetails, type SeasonSummary } from '@raven/core'
import { createQueryClient } from '@raven/ui/headless'
import { api } from '@/lib/api'
import { BINGE_COPY } from '@/lib/binge'
import { BingePage, HomeBinge } from '@/pages/BingePage/BingePage'
import { fakeBinge } from '@/test/fakeBinge'
import { itemDetails, itemSummary } from '@/test/fixtures'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'

let binge = fakeBinge()

type SeasonProps = { id: number; episodeCount: number; watchedCount: number }

// A season on its show's page, with how many of its episodes are on disk and watched.
const seasonSummary = ({ id, episodeCount, watchedCount }: SeasonProps): SeasonSummary => ({
  ...itemSummary({ id }),
  type: ITEM_TYPES.season,
  runtime: null,
  episodeCount,
  watchedCount,
})

// The ids the server holds, as `mark` adds them in order: the newest first.
const mark = (...ids: number[]) => {
  binge.restore()
  binge = fakeBinge({ ids: ids.toReversed() })
}

describe('BingePage', () => {
  const item = spyOn(api, 'getItem')
  afterEach(() => {
    cleanup()
    item.mockReset()
    binge.restore()
    binge = fakeBinge()
  })

  it('explains binge mode with a library link when no shows are selected', async () => {
    renderWithProviders({ ui: <BingePage /> })
    expect(await screen.findByRole('heading', { name: BINGE_COPY.emptyTitle })).toBeInTheDocument()
    expect(screen.getByText(BINGE_COPY.emptyBody)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: BINGE_COPY.browse })).toHaveAttribute(
      'href',
      '/libraries',
    )
    expect(item).not.toHaveBeenCalled()
  })

  it('renders nothing on home when no shows are selected', () => {
    renderWithProviders({ ui: <HomeBinge /> })
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('lists a show binged to its end under the history, and leaves it off home', async () => {
    binge.restore()
    binge = fakeBinge({ ids: [1], historyIds: [2] })
    item.mockImplementation(async (id) =>
      itemDetails({ id, type: ITEM_TYPES.show, title: `Series ${id}` }),
    )
    renderWithProviders({ ui: <BingePage /> })
    const history = await screen.findByRole('region', { name: BINGE_COPY.history })
    expect(await within(history).findByRole('link', { name: 'Series 2' })).toBeInTheDocument()
    const current = screen.getByRole('region', { name: BINGE_COPY.current })
    expect(await within(current).findByRole('link', { name: 'Series 1' })).toBeInTheDocument()
    expect(within(current).queryByRole('link', { name: 'Series 2' })).toBeNull()
    cleanup()
    renderWithProviders({ ui: <HomeBinge /> })
    await screen.findByText('Series 1')
    expect(screen.queryByText('Series 2')).toBeNull()
  })

  it('shows no history until a show is binged to its end', async () => {
    mark(1)
    item.mockImplementation(async (id) => itemDetails({ id, type: ITEM_TYPES.show }))
    renderWithProviders({ ui: <BingePage /> })
    expect(await screen.findByRole('region', { name: BINGE_COPY.current })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: BINGE_COPY.history })).toBeNull()
  })

  it('lists only shows the server still allows, newest selection first', async () => {
    mark(1, 2)
    item.mockImplementation(async (id) =>
      itemDetails({ id, type: ITEM_TYPES.show, title: `Series ${id}` }),
    )
    renderWithProviders({ ui: <BingePage /> })
    await screen.findByRole('link', { name: /Series 1/ })
    expect(screen.getAllByRole('listitem').map((entry) => entry.textContent)).toEqual([
      expect.stringContaining('Series 2'),
      expect.stringContaining('Series 1'),
    ])
  })

  it('shows each show as a row with a bar of how much of it has been watched', async () => {
    mark(3)
    item.mockImplementation(async (id) =>
      itemDetails({
        id,
        type: ITEM_TYPES.show,
        title: 'Severance',
        children: [
          seasonSummary({ id: 30, episodeCount: 9, watchedCount: 9 }),
          seasonSummary({ id: 31, episodeCount: 10, watchedCount: 3 }),
        ],
      }),
    )
    renderWithProviders({ ui: <BingePage /> })
    const bar = await screen.findByRole('progressbar', { name: '12 of 19 episodes watched' })
    expect(bar).toHaveAttribute('value', '12')
    expect(bar).toHaveAttribute('max', '19')
    expect(screen.getByText('12 of 19 episodes · 63%')).toBeInTheDocument()
  })

  it('shows loading on its page but hides the home section until a show arrives', async () => {
    mark(1)
    item.mockImplementation(() => held<ItemDetails>().promise)
    const view = renderWithProviders({ ui: <HomeBinge /> })
    expect(screen.queryByRole('region')).toBeNull()
    view.unmount()
    renderWithProviders({ ui: <BingePage /> })
    expect(await screen.findByText(BINGE_COPY.loading)).toBeInTheDocument()
  })

  it('does not show failed or non-show entries on home', async () => {
    mark(1, 2)
    item.mockImplementation(async (id) => {
      if (id === 1) throw new Error('Access denied')
      return itemDetails({ id, type: ITEM_TYPES.movie })
    })
    renderWithProviders({ ui: <HomeBinge /> })
    await waitFor(() => expect(item).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('hides locked selections on home', async () => {
    mark(1)
    const client = createQueryClient()
    client.setDefaultOptions({ queries: { retry: false } })
    item.mockRejectedValue(new ApiError({ status: 423, message: 'Locked' }))
    const view = renderWithProviders({ ui: <HomeBinge />, client })
    await waitFor(() => expect(client.isFetching()).toBe(0))
    expect(screen.queryByRole('region')).toBeNull()
    view.unmount()
    renderWithProviders({ ui: <BingePage />, client })
    expect(await screen.findByRole('alert')).toHaveTextContent(BINGE_COPY.unavailable)
  })

  it('offers retry and removal for an unavailable selection', async () => {
    mark(1)
    item.mockRejectedValue(new Error('Access denied'))
    renderWithProviders({ ui: <BingePage /> })
    expect(await screen.findByRole('alert')).toHaveTextContent(BINGE_COPY.unavailable)
    item.mockImplementation(async (id) =>
      itemDetails({ id, type: ITEM_TYPES.show, title: 'Available again' }),
    )
    await userEvent.click(screen.getByRole('button', { name: BINGE_COPY.retry }))
    expect(await screen.findByRole('link', { name: /Available again/ })).toBeInTheDocument()
  })

  it('frees a slot when a deleted show is removed', async () => {
    mark(1)
    item.mockRejectedValue(new Error('Not found'))
    renderWithProviders({ ui: <BingePage /> })
    await userEvent.click(await screen.findByRole('button', { name: BINGE_COPY.remove }))
    expect(await screen.findByRole('heading', { name: BINGE_COPY.emptyTitle })).toBeInTheDocument()
    expect(binge.state().ids).toEqual([])
  })
})
