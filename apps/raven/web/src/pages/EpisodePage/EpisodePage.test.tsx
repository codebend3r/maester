import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { usePlayerPrefs } from '@raven/ui/headless'
import { ITEM_IMAGE_KINDS, type ItemDetails } from '@raven/core'
import { ITEM_BACKDROP_SIZES } from '@/components/ItemHeader/ItemHeader'
import { Route, Routes } from 'react-router-dom'
import { api } from '@/lib/api'
import { ravenPlayer } from '@/lib/ravenPlayer'
import { EpisodePage } from '@/pages/EpisodePage/EpisodePage'
import { library, mediaItem } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'
import { EPISODE_ONE, EPISODE_TWO, SEASON_ONE, SEVERANCE, episodeDetails } from '@/test/tv'

describe('EpisodePage', () => {
  const spies = {
    item: spyOn(api, 'getItem'),
    libraries: spyOn(api, 'listLibraries'),
    tracks: spyOn(api, 'getTracks'),
  }

  afterEach(() => {
    spies.item.mockReset()
    spies.libraries.mockReset()
    spies.tracks.mockReset()
  })

  type OpenProps = { details?: ItemDetails; route?: string; show?: ItemDetails }

  const open = ({
    details = episodeDetails(EPISODE_TWO),
    route = '/episodes/7',
    show,
  }: OpenProps = {}) => {
    spies.item.mockImplementation(async (id) => (show && id === show.id ? show : details))
    spies.libraries.mockImplementation(async () => [
      library({ id: 2, name: 'TV' }),
      library({ id: 3, name: '4K TV' }),
    ])
    spies.tracks.mockImplementation(async () => ({
      audio: [],
      subtitles: [],
      defaultAudio: null,
      frameRate: null,
    }))
    renderWithProviders({
      ui: (
        <Routes>
          <Route path="episodes/:id" element={<EpisodePage />} />
        </Routes>
      ),
      route,
    })
  }

  it('shows the show and number, the title, air date, summary, guests and Resume', async () => {
    open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Half Loop' })).toBeInTheDocument()
    expect(screen.getByText('E02')).toBeInTheDocument()
    expect(screen.getByText(/18 Feb 2022|Feb 18, 2022/)).toBeInTheDocument()
    expect(screen.getByText('Half Loop is an episode.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Resume from 10:00' })).toHaveAttribute(
      'href',
      '/watch/13',
    )
    expect(screen.getByRole('heading', { name: 'Guest stars & crew' })).toBeInTheDocument()
    expect(screen.getByText('Mr. Milchick')).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: 'Severance' }).map((link) => link.getAttribute('href')),
    ).toEqual([
      `/shows/4/seasons/1?library=${EPISODE_TWO.libraryId}`,
      `/shows/4?library=${EPISODE_TWO.libraryId}`,
    ])
  })

  it('links its show and its season from the line over its title, in its library', async () => {
    open()
    await screen.findByRole('heading', { level: 1, name: 'Half Loop' })
    expect(screen.getByRole('link', { name: 'Season 1' })).toHaveAttribute(
      'href',
      `/shows/4/seasons/1?library=${EPISODE_TWO.libraryId}`,
    )
  })

  it('says how much is left of an episode started, and how far through it Watched is', async () => {
    open()
    expect(await screen.findByText('45m left')).toBeInTheDocument()
    const watched = screen.getByRole('button', { name: 'Watched' })
    expect(watched).toHaveTextContent(/^\d+%$/)
    expect(watched).toHaveAttribute('aria-pressed', 'mixed')
  })

  it('leads to the episodes either side in its season, in the same library', async () => {
    spies.libraries.mockImplementation(async () => [library({ id: 2, name: 'TV' })])
    spies.tracks.mockImplementation(async () => ({
      audio: [],
      subtitles: [],
      defaultAudio: null,
      frameRate: null,
    }))
    spies.item.mockImplementation(async (id) => {
      if (id === 4) return SEVERANCE
      if (id === 5) return SEASON_ONE
      return id === 6 ? episodeDetails(EPISODE_ONE) : episodeDetails(EPISODE_TWO)
    })
    renderWithProviders({
      ui: (
        <Routes>
          <Route path="episodes/:id" element={<EpisodePage />} />
        </Routes>
      ),
      route: '/episodes/7',
    })
    const either = await screen.findByRole('navigation', { name: 'Episodes either side' })
    const previous = within(either).getByRole('link', { name: 'Previous: Good News About Hell' })
    expect(previous.querySelector('img')?.getAttribute('srcset')).toContain('?w=1280 1280w')
    expect(previous).toHaveAttribute('href', `/episodes/6?library=${EPISODE_TWO.libraryId}`)
    expect(within(previous).getByText('S01E01')).toBeInTheDocument()
    expect(within(either).queryByRole('link', { name: /^Next/ })).toBeNull()
  })

  it("lies under its season's backdrop, which is its show's, and under its still for a show with none", async () => {
    const backdrop = () =>
      document.querySelector<HTMLImageElement>('img[alt=""][src*="/api/pictures/"]')?.src ?? ''
    open({ show: { ...SEVERANCE, backdropVersion: 'b4', libraryPictures: [] } })
    await waitFor(() => expect(backdrop()).toContain('/api/pictures/items/4/backdrop/b4'))
    cleanup()
    open({ show: { ...SEVERANCE, backdropVersion: null } })
    await waitFor(() => expect(backdrop()).toContain('/api/pictures/items/7/still/still1'))
  })

  it("offers the image CDN's narrower copies of its show's backdrop, as wide as the screen, and a narrow one for the glow past the column", async () => {
    const srcSet = '/.netlify/images?w=480 480w, /.netlify/images 1280w'
    const widths = spyOn(api, 'itemImageSrcSet').mockReturnValue(srcSet)
    open({ show: { ...SEVERANCE, backdropVersion: 'b4', libraryPictures: [] } })
    const pictures = () => [
      ...document.querySelectorAll('img[src*="/api/pictures/items/4/backdrop/b4"]'),
    ]
    await waitFor(() => expect(pictures()).toHaveLength(2))
    expect(widths).toHaveBeenCalledWith({
      id: 4,
      kind: ITEM_IMAGE_KINDS.backdrop,
      version: 'b4',
    })
    expect(pictures().map((picture) => picture.getAttribute('srcset'))).toEqual([srcSet, srcSet])
    expect(pictures().map((picture) => picture.getAttribute('sizes'))).toEqual([
      '25vw',
      ITEM_BACKDROP_SIZES,
    ])
    widths.mockRestore()
  })

  it('plays from its still', async () => {
    open()
    const still = await screen.findByRole('link', { name: 'Play Half Loop' })
    expect(still).toHaveAttribute('href', '/watch/13')
    expect(still.querySelector('img')).not.toBeNull()
  })

  it("plays the file of the library the address names, never another library's", async () => {
    const uhd = mediaItem({ ...EPISODE_TWO, id: 14, libraryId: 3, position: 0 })
    open({
      details: { ...episodeDetails(EPISODE_TWO), versions: [EPISODE_TWO, uhd] },
      route: '/episodes/7?library=3',
    })
    expect(await screen.findByRole('link', { name: 'Play' })).toHaveAttribute('href', '/watch/14')
    expect(screen.queryByRole('heading', { name: 'Versions' })).toBeNull()
  })

  it('sends a media target from its Watched toggle', async () => {
    const calls: unknown[] = []
    const set = spyOn(api, 'setWatched').mockImplementation(async (input) => {
      calls.push(input)
    })
    open()
    // Under way, so partly watched: pressing it marks it watched.
    const toggle = await screen.findByRole('button', { name: 'Watched' })
    expect(toggle).toHaveAttribute('aria-pressed', 'mixed')
    await userEvent.click(toggle)
    set.mockRestore()
    expect(calls).toEqual([{ watched: true, targets: [{ kind: 'media', id: EPISODE_TWO.id }] }])
  })

  describe('Download to Raven', () => {
    const handoff = spyOn(ravenPlayer, 'open').mockImplementation(() => {})

    afterEach(() => {
      handoff.mockClear()
    })

    it('is left out while this browser does not open videos in Raven', async () => {
      open()
      await screen.findByRole('heading', { name: 'Half Loop' })
      expect(screen.queryByRole('button', { name: 'Download to Raven' })).toBeNull()
    })

    it('hands the episode file to Raven', async () => {
      usePlayerPrefs.setState({ opensInRavenPlayer: true })
      open()
      await userEvent.click(await screen.findByRole('button', { name: 'Download to Raven' }))
      expect(handoff).toHaveBeenCalledTimes(1)
      expect(handoff).toHaveBeenCalledWith(
        `raven://download?server=${encodeURIComponent(window.location.origin)}&media=13`,
      )
    })
  })
})
