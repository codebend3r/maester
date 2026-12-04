import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import type { PosterEntry } from '@raven/core'
import { api } from '@/lib/api'
import { ContinueWatchingPage } from '@/pages/ContinueWatchingPage/ContinueWatchingPage'
import { mediaItem } from '@/test/fixtures'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'
import { EPISODE_TWO, SEASON_ONE_CARD, SEVERANCE } from '@/test/tv'
import { moveOnScreen, startOnScreen } from '@/test/viewport'

const getHomeInProgress = spyOn(api, 'getHomeInProgress')
const getItem = spyOn(api, 'getItem')

const open = (inProgress: PosterEntry[]) => {
  getHomeInProgress.mockImplementation(async () => inProgress)
  renderWithProviders({ ui: <ContinueWatchingPage /> })
}

describe('ContinueWatchingPage', () => {
  afterEach(() => {
    cleanup()
    startOnScreen(true)
    getHomeInProgress.mockReset()
    getItem.mockReset()
  })

  it('lists every video in progress, past the few the home page shows', async () => {
    const watching = Array.from({ length: 10 }, (_, index) => ({
      media: mediaItem({ id: 100 + index, title: `Halfway ${index}`, position: 60 }),
      poster: null,
    }))
    open(watching)
    expect(await screen.findByRole('heading', { name: 'Continue watching' })).toBeInTheDocument()
    const tiles = await screen.findAllByRole('listitem')
    expect(tiles).toHaveLength(10)
    expect(within(tiles[9]!).getByRole('link', { name: /^Play / })).toBeInTheDocument()
  })

  it('says so while it reads, and when nothing is in progress', async () => {
    getHomeInProgress.mockImplementation(() => held<PosterEntry[]>().promise)
    renderWithProviders({ ui: <ContinueWatchingPage /> })
    expect(await screen.findByText('Gathering what you were watching')).toBeInTheDocument()
    cleanup()
    open([])
    expect(await screen.findByText(/Nothing in progress/)).toBeInTheDocument()
  })

  it("asks for no tile's art until the tile nears the screen", async () => {
    startOnScreen(false)
    getItem.mockImplementation(async () => SEVERANCE)
    open([{ media: EPISODE_TWO, poster: SEASON_ONE_CARD }])
    const [tile] = await screen.findAllByRole('listitem')
    expect(getItem).not.toHaveBeenCalled()

    moveOnScreen({ target: tile!, isOnScreen: true })
    await waitFor(() => expect(getItem).toHaveBeenCalledTimes(1))
  })
})
