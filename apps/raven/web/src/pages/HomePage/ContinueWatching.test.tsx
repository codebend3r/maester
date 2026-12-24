import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { ITEM_IMAGE_KINDS, mediaLabel } from '@raven/core'
import { QueryClient } from '@tanstack/react-query'
import { KEY_PREFIXES } from '@raven/ui/headless'
import { api } from '@/lib/api'
import { ContinueWatching, TILE_BACKDROP_SIZES, timeLeft } from '@/pages/HomePage/ContinueWatching'
import { usePictureMemory } from '@/stores/pictureMemory'
import { RELEASED_LABEL, itemDetails, itemSummary, matchedMovie, mediaItem } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'
import { EPISODE_TWO, SEASON_ONE_CARD } from '@/test/tv'
import { reported } from '@/test/viewport'

const MOVIE = matchedMovie({
  id: 20,
  duration: 6000,
  position: 1500,
  item: itemSummary({ id: 40, posterVersion: 'p1', backdropVersion: 'b1' }),
})

const section = () => screen.getByRole('region', { name: 'Continue watching' })
const tiles = () => within(section()).getAllByRole('listitem')

describe('timeLeft', () => {
  it('says how long is left, in hours and minutes', () => {
    expect(timeLeft(MOVIE)).toBe('1h 15m left')
    expect(timeLeft(EPISODE_TWO)).toBe('45m left')
  })

  it('says nothing until the length is known, or once nothing is left', () => {
    expect(timeLeft(mediaItem({ duration: null, position: 30 }))).toBeNull()
    expect(timeLeft(mediaItem({ duration: 300, position: 300 }))).toBeNull()
  })
})

describe('ContinueWatching', () => {
  afterEach(() => {
    cleanup()
    usePictureMemory.getState().forget()
  })

  it('shows each video in progress as a tile under its heading, the most recent first', () => {
    renderWithProviders({
      ui: (
        <ContinueWatching
          entries={[
            { media: EPISODE_TWO, poster: SEASON_ONE_CARD },
            { media: MOVIE, poster: MOVIE.item },
          ]}
        />
      ),
    })
    expect(within(section()).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Continue watching',
    )
    expect(tiles().map((tile) => tile.textContent)).toEqual([
      'SeveranceS01E02 · Half Loop1080p HEVC45m left',
      `Busboys${RELEASED_LABEL}1080p HEVC1h 15m left`,
    ])
  })

  it('resumes the video from anywhere on the tile, and opens its page from its name', () => {
    renderWithProviders({
      ui: <ContinueWatching entries={[{ media: EPISODE_TWO, poster: SEASON_ONE_CARD }]} />,
    })
    const [tile] = tiles()
    expect(
      within(tile!).getByRole('link', { name: `Play ${mediaLabel(EPISODE_TWO)}` }),
    ).toHaveAttribute('href', '/watch/13')
    expect(within(tile!).getByRole('link', { name: mediaLabel(EPISODE_TWO) })).toHaveAttribute(
      'href',
      '/episodes/7?library=2',
    )
  })

  it("wears its show's backdrop, with the show's logo in the corner, once the show's page is read", async () => {
    const client = new QueryClient()
    client.setQueryData(
      KEY_PREFIXES.item(4),
      itemDetails({ id: 4, backdropVersion: 'b9', logoVersion: 'l9' }),
    )
    const episode = {
      ...EPISODE_TWO,
      item: { ...EPISODE_TWO.item!, show: { id: 4, title: 'Severance' } },
    }
    renderWithProviders({
      ui: <ContinueWatching entries={[{ media: episode, poster: SEASON_ONE_CARD }]} />,
      client,
    })
    await reported()
    const sources = [...section().querySelectorAll('img')].map((img) => img.getAttribute('src'))
    expect(sources).toEqual([
      expect.stringContaining('/api/pictures/items/4/logo'),
      expect.stringContaining('/api/pictures/items/4/backdrop'),
    ])
    expect(section().querySelector('img[src*="/logo"]')?.getAttribute('alt')).toBe('')
    // The logo stands for the name: it is the page link, and the name is not written out again.
    const page = within(section()).getByRole('link', { name: mediaLabel(episode) })
    expect(page).toHaveAttribute('href', '/episodes/7?library=2')
    expect(page.querySelector('img[src*="/logo"]')).not.toBeNull()
    expect(page.textContent).toBe('')
  })

  it('wears what it wore last time while its show is read, and remembers the files it drew', async () => {
    const read = spyOn(api, 'getItem').mockReturnValue(new Promise(() => undefined))
    usePictureMemory.getState().noteArt({ id: 40, backdropVersion: 'b9', logoVersion: 'l9' })
    renderWithProviders({ ui: <ContinueWatching entries={[{ media: MOVIE, poster: null }]} /> })
    await reported()
    const logo = section().querySelector('img[src*="/items/40/logo/l9"]')
    expect(section().querySelector('img[src*="/items/40/backdrop/b9"]')).not.toBeNull()
    fireEvent.load(logo!)
    expect(usePictureMemory.getState().painted.continueWatching).toEqual([
      expect.stringContaining('/items/40/logo/l9'),
    ])
    read.mockRestore()
  })

  it("offers the image CDN's narrower backdrops, sized to the tile", async () => {
    const srcSet = '/.netlify/images?w=480 480w, /.netlify/images 1280w'
    const widths = spyOn(api, 'itemImageSrcSet').mockReturnValue(srcSet)
    const client = new QueryClient()
    client.setQueryData(KEY_PREFIXES.item(40), itemDetails({ id: 40, backdropVersion: 'b9' }))
    renderWithProviders({
      ui: <ContinueWatching entries={[{ media: MOVIE, poster: null }]} />,
      client,
    })
    await reported()
    const backdrop = section().querySelector('img[src*="/backdrop"]')
    expect(widths).toHaveBeenCalledWith({ id: 40, kind: ITEM_IMAGE_KINDS.backdrop, version: 'b9' })
    expect(backdrop).toHaveAttribute('srcset', srcSet)
    expect(backdrop).toHaveAttribute('sizes', TILE_BACKDROP_SIZES)
    widths.mockRestore()
  })

  it('shows a frame grab as its backdrop where the show has no art to read', async () => {
    const clip = mediaItem({
      id: 8,
      title: 'Clip',
      duration: 600,
      position: 60,
      thumbnailVersion: 3,
    })
    renderWithProviders({ ui: <ContinueWatching entries={[{ media: clip, poster: null }]} /> })
    await reported()
    const sources = [...section().querySelectorAll('img')].map((img) => img.getAttribute('src'))
    expect(sources).toEqual(['/api/media/8/thumbnail?v=3'])
  })

  it('has only the link that plays a file with no page, its name as plain words', () => {
    const clip = mediaItem({ id: 8, title: 'Clip', duration: 600, position: 60 })
    renderWithProviders({ ui: <ContinueWatching entries={[{ media: clip, poster: null }]} /> })
    expect(
      within(section())
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/watch/8'])
    expect(within(section()).getByText('Clip')).toBeInTheDocument()
  })

  it('draws no picture for a video with no art at all, only its words', () => {
    const blank = mediaItem({ id: 9, title: 'Blank', thumbnail: 'pending', position: 30 })
    renderWithProviders({ ui: <ContinueWatching entries={[{ media: blank, poster: null }]} /> })
    expect(section().querySelectorAll('img')).toHaveLength(0)
    expect(within(section()).getByText('Blank')).toBeInTheDocument()
  })

  it('marks its resolution beside the year, and leaves it out of a file not yet probed', () => {
    const unprobed = mediaItem({
      id: 8,
      title: 'Clip',
      duration: 600,
      position: 60,
      width: null,
      height: null,
    })
    renderWithProviders({
      ui: (
        <ContinueWatching
          entries={[
            { media: MOVIE, poster: MOVIE.item },
            { media: unprobed, poster: null },
          ]}
        />
      ),
    })
    const [movie, clip] = tiles()
    expect(within(movie!).getByLabelText('Video resolution: 1080p')).toHaveTextContent('1080p')
    expect(within(clip!).queryByLabelText(/^Video resolution/)).toBeNull()
  })

  it("opens the card's menu on a right click", () => {
    renderWithProviders({
      ui: <ContinueWatching entries={[{ media: MOVIE, poster: MOVIE.item }]} />,
    })
    fireEvent.contextMenu(within(section()).getByRole('link', { name: 'Play Busboys (2026)' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })
})
