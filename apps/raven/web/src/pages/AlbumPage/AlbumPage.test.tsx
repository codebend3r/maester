import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import {
  ALBUM_COVER_KINDS,
  ALBUM_COVER_LARGE_WIDTH,
  type AlbumDetails,
  ApiError,
} from '@raven/core'
import { AUDIO_STATES, playingIdOf, useAudioQueue, usePlayerPrefs } from '@raven/ui/headless'
import { useToasts } from '@raven/ui'
import { Route, Routes } from 'react-router-dom'
import { ALBUM_COVER_DIALOG_COPY } from '@/components/AlbumCoverDialog/copy'
import { api } from '@/lib/api'
import { ravenPlayer } from '@/lib/ravenPlayer'
import { AlbumPage } from '@/pages/AlbumPage/AlbumPage'
import { library, mediaItem } from '@/test/fixtures'
import {
  album,
  albumDetails,
  albumMatchCandidate,
  playlistDetails,
  playlistSummary,
  track,
} from '@/test/music'
import { renderWithProviders } from '@/test/render'
import { atViewportWidth } from '@/test/viewport'

type RenderPageProps = Pick<Parameters<typeof renderWithProviders>[0], 'adminLock'>

const renderPage = (props: RenderPageProps = {}) =>
  renderWithProviders({
    ui: (
      <Routes>
        <Route path="/albums/:id" element={<AlbumPage />} />
      </Routes>
    ),
    route: '/albums/7',
    libraries: [library({ id: 3, name: 'Music' })],
    ...props,
  })

type DiscOfProps = { disc: number; ids: readonly number[] }

// A disc's tracks, numbered from one, each 150 seconds long.
const discOf = ({ disc, ids }: DiscOfProps) =>
  ids.map((id, index) =>
    track({ id, disc, number: index + 1, title: `Track ${id}`, duration: 150 }),
  )

// A song's ⋮ menu, opened from its row.
const openMenu = (title: string) => {
  const name = `More for ${title}`
  fireEvent.click(screen.getByRole('button', { name }))
  return screen.getByRole('dialog', { name })
}

describe('AlbumPage', () => {
  beforeEach(() => {
    useAudioQueue.getState().clear()
    spyOn(api, 'getAlbum').mockResolvedValue(albumDetails())
    spyOn(api, 'getLibrary').mockResolvedValue(library({ id: 3, name: 'Music' }))
  })

  afterEach(() => {
    cleanup()
    mock.restore()
    useAudioQueue.getState().clear()
  })

  it('shows the album, its artists and facts, and its tracks', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'OK Computer' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Radiohead' })).toHaveAttribute('href', '/artists/1')
    expect(screen.getByText('1997 · Album · 2 tracks · 7 min')).toBeTruthy()
    expect(screen.getByText('Parlophone')).toBeTruthy()
    const tracks = screen.getByRole('list', { name: 'Tracks' })
    expect(tracks).toHaveTextContent('Airbag')
    expect(tracks).toHaveTextContent('Paranoid Android')
    expect(tracks).toHaveTextContent('3:20')
  })

  it('plays the album from the start, from a track, and queues it next or at the end', async () => {
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(useAudioQueue.getState().queue.items).toEqual([101, 102])
    expect(useAudioQueue.getState().queue.source).toEqual({ kind: 'album', id: 7 })
    expect(useAudioQueue.getState().state).toBe(AUDIO_STATES.loading)
    fireEvent.click(screen.getByRole('button', { name: 'Play Paranoid Android' }))
    expect(useAudioQueue.getState().queue.at).toBe(1)
    act(() => useAudioQueue.getState().engine.state(AUDIO_STATES.playing))
    expect(screen.getByRole('button', { name: 'Pause Paranoid Android' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add to queue' }))
    expect(useAudioQueue.getState().queue.items).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: 'Play next' }))
    expect(useAudioQueue.getState().queue.order.slice(2, 4)).toEqual([4, 5])
  })

  it('lists the discs apart, naming each track’s artists when they differ', async () => {
    spyOn(api, 'getAlbum').mockResolvedValue(
      albumDetails({
        discCount: 2,
        tracks: [
          track({ id: 101, disc: 1 }),
          track({ id: 102, disc: 2, title: 'Guest', artists: [{ id: 9, name: 'Someone' }] }),
        ],
      }),
    )
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    expect(screen.getByRole('heading', { level: 2, name: 'Disc 2' })).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Disc 2 tracks' })).toHaveTextContent('Someone')
    fireEvent.click(screen.getByRole('button', { name: 'Play Guest' }))
    expect(useAudioQueue.getState().queue.at).toBe(1)
  })

  it('lists one disc as one list, with no heading or facts of its own', async () => {
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    expect(screen.getAllByRole('list')).toHaveLength(1)
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    expect(screen.queryByText('2 tracks · 7 min')).toBeNull()
    expect(
      screen.getByRole('list', { name: 'Tracks' }).parentElement?.parentElement,
    ).toHaveAttribute('data-layout', 'single')
  })

  it('heads each disc with its name and how much is on it', async () => {
    spyOn(api, 'getAlbum').mockResolvedValue(
      albumDetails({
        discCount: 2,
        tracks: [...discOf({ disc: 1, ids: [101, 102, 103] }), ...discOf({ disc: 2, ids: [104] })],
      }),
    )
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    const first = screen.getByRole('region', { name: 'Disc 1' })
    expect(within(first).getByRole('heading', { level: 2, name: 'Disc 1' })).toBeTruthy()
    expect(first).toHaveTextContent('3 tracks · 8 min')
    const second = screen.getByRole('region', { name: 'Disc 2' })
    expect(second).toHaveTextContent('1 track · 3 min')
    expect(first.parentElement).toHaveAttribute('data-layout', 'pair')
    fireEvent.click(within(second).getByRole('button', { name: 'Play Track 104' }))
    expect(useAudioQueue.getState().queue.at).toBe(3)
  })

  it.each([
    { count: 3, layout: 'trio' },
    { count: 4, layout: 'pair' },
    { count: 6, layout: 'pair' },
  ])('lays $count discs out as $layout', async ({ count, layout }) => {
    spyOn(api, 'getAlbum').mockResolvedValue(
      albumDetails({
        discCount: count,
        tracks: Array.from({ length: count }, (_, index) =>
          discOf({ disc: index + 1, ids: [200 + index] }),
        ).flat(),
      }),
    )
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(count)
    expect(screen.getByRole('region', { name: 'Disc 1' }).parentElement).toHaveAttribute(
      'data-layout',
      layout,
    )
  })

  it('likes and unlikes a track from its row without playing it', async () => {
    const favourites = spyOn(api, 'listLibraryFavourites').mockResolvedValue([])
    const answer = Promise.withResolvers<ReturnType<typeof mediaItem>>()
    const set = spyOn(api, 'setFavourite').mockImplementation(() => answer.promise)
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    const row = screen.getByRole('button', { name: 'More for Airbag' }).closest('li')
    if (!row) throw new Error('No row for Airbag')
    const names = within(row)
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'))
    expect(names).toEqual(['Play Airbag', 'Add Airbag to favourites', 'More for Airbag'])

    const heart = screen.getByRole('button', { name: 'Add Airbag to favourites' })
    expect(heart).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(heart)
    expect(await screen.findByRole('button', { name: 'Remove Airbag from favourites' })).toBe(heart)
    expect(heart).toHaveAttribute('aria-pressed', 'true')
    expect(set).toHaveBeenCalledWith({ id: 101, favourite: true })
    expect(
      screen.getByRole('button', { name: 'Add Paranoid Android to favourites' }),
    ).toHaveAttribute('aria-pressed', 'false')

    // The server answers, and the favourites read again now list the track.
    favourites.mockResolvedValue([{ media: mediaItem({ id: 101 }), poster: null }])
    await act(async () => answer.resolve(mediaItem({ id: 101 })))
    await waitFor(() => expect(favourites).toHaveBeenCalledTimes(2))
    expect(heart).toHaveAttribute('aria-pressed', 'true')

    set.mockResolvedValue(mediaItem({ id: 101 }))
    favourites.mockResolvedValue([])
    fireEvent.click(heart)
    await waitFor(() => expect(set).toHaveBeenLastCalledWith({ id: 101, favourite: false }))
    expect(await screen.findByRole('button', { name: 'Add Airbag to favourites' })).toBe(heart)
    expect(useAudioQueue.getState().queue.items).toEqual([])
    expect(useAudioQueue.getState().state).toBe(AUDIO_STATES.empty)
  })

  it('says so when a track cannot be liked', async () => {
    spyOn(api, 'listLibraryFavourites').mockResolvedValue([])
    spyOn(api, 'setFavourite').mockRejectedValue(new ApiError({ status: 503, message: 'Busy' }))
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    fireEvent.click(screen.getByRole('button', { name: 'Add Airbag to favourites' }))
    await waitFor(() =>
      expect(useToasts.getState().toasts.map((toast) => toast.message)).toContain(
        'Could not change the favourite. Try again.',
      ),
    )
    useToasts.setState({ toasts: [] })
  })

  it('names the actions under Play and Shuffle, the heart and the download among them', async () => {
    usePlayerPrefs.setState({ opensInRavenPlayer: true })
    try {
      renderPage()
      await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
      expect(screen.getByRole('button', { name: 'Favourite' })).toHaveTextContent('Favourite')
      expect(screen.getByRole('button', { name: 'Download to Raven' })).toHaveTextContent(
        'Download',
      )
      expect(screen.getByRole('button', { name: 'Shuffle' })).toHaveTextContent('Shuffle')
    } finally {
      cleanup()
      usePlayerPrefs.setState({ opensInRavenPlayer: false })
    }
  })

  it('keeps Fix match from whoever may not manage', async () => {
    renderPage({ adminLock: { state: 'on', available: true } })
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Fix match' })).toBeNull()
  })

  it('offers Match for an album not matched yet', async () => {
    spyOn(api, 'getAlbum').mockResolvedValue(albumDetails({ album: album({ match: 'unmatched' }) }))
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    expect(screen.getByRole('button', { name: 'Match' })).toBeTruthy()
  })

  it('offers Fix match to whoever may manage, and points the album at the pick', async () => {
    spyOn(api, 'searchAlbumMatches').mockResolvedValue([albumMatchCandidate()])
    const setMatch = spyOn(api, 'setAlbumMatch').mockResolvedValue(albumDetails())
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    fireEvent.click(screen.getByRole('button', { name: 'Fix match' }))
    const dialog = await screen.findByRole('dialog', { name: 'Fix match' })
    expect(dialog).toHaveTextContent('Best match')
    fireEvent.click(await screen.findByRole('button', { name: 'Choose OK Computer by Radiohead' }))
    await waitFor(() =>
      expect(setMatch).toHaveBeenCalledWith({
        albumId: 7,
        mbid: '11111111-1111-4111-8111-000000000002',
      }),
    )
  })

  it('offers Choose cover to whoever may manage, and wears the pick', async () => {
    spyOn(api, 'listAlbumCovers').mockResolvedValue({
      options: [
        {
          key: 'front1',
          kind: ALBUM_COVER_KINDS.release,
          width: 3000,
          height: 3000,
          isClean: true,
        },
      ],
      current: null,
      best: 'front1',
      isChosen: false,
    })
    const setCover = spyOn(api, 'setAlbumCover').mockResolvedValue(
      albumDetails({ album: { ...albumDetails().album, coverVersion: 'picked' } }),
    )
    const { container } = renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    expect(container.querySelector('header img')?.getAttribute('srcset')).toContain(
      `w=${ALBUM_COVER_LARGE_WIDTH}`,
    )
    fireEvent.click(screen.getByRole('button', { name: ALBUM_COVER_DIALOG_COPY.choose }))
    const dialog = await screen.findByRole('dialog', { name: ALBUM_COVER_DIALOG_COPY.title })
    expect(dialog).toBeTruthy()
    fireEvent.click(
      await screen.findByRole('button', {
        name: new RegExp(`^${ALBUM_COVER_DIALOG_COPY.kinds[ALBUM_COVER_KINDS.release]}`),
      }),
    )
    await waitFor(() => expect(setCover).toHaveBeenCalledWith({ albumId: 7, key: 'front1' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: ALBUM_COVER_DIALOG_COPY.title })).toBeNull(),
    )
  })

  it('marks the album a favourite before the server answers', async () => {
    const answer = Promise.withResolvers<AlbumDetails>()
    const mark = spyOn(api, 'setAlbumFavourite').mockImplementation(() => answer.promise)
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    const heart = screen.getByRole('button', { name: 'Favourite' })
    expect(heart).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(heart)
    await waitFor(() => expect(heart).toHaveAttribute('aria-pressed', 'true'))
    expect(mark).toHaveBeenCalledWith({ albumId: 7, favourite: true })
    answer.resolve(albumDetails({ isFavourite: true }))
  })

  it('adds a track, or the whole album, to a playlist', async () => {
    spyOn(api, 'listPlaylists').mockResolvedValue([playlistSummary()])
    const append = spyOn(api, 'appendPlaylistTracks').mockResolvedValue(playlistDetails())
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    fireEvent.click(
      within(openMenu('Paranoid Android')).getByRole('button', { name: 'Add to playlist' }),
    )
    fireEvent.click(await screen.findByRole('button', { name: /Evening/ }))
    await waitFor(() => expect(append).toHaveBeenCalledWith({ id: 5, mediaIds: [102] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Add to playlist' }))
    fireEvent.click(await screen.findByRole('button', { name: /Evening/ }))
    await waitFor(() => expect(append).toHaveBeenLastCalledWith({ id: 5, mediaIds: [101, 102] }))
  })

  it('repeats a song from its menu, marked in its row, before it plays', async () => {
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    const menu = openMenu('Airbag')
    expect(within(menu).getByRole('radio', { name: 'Off' })).toBeChecked()
    fireEvent.click(within(menu).getByRole('radio', { name: 'Once' }))
    // It stays open on a repeat, and Escape closes it back onto its button.
    fireEvent.keyDown(within(menu).getByRole('radio', { name: 'Once' }), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    const trigger = screen.getByRole('button', { name: 'More for Airbag' })
    expect(trigger).toHaveFocus()
    expect(trigger.closest('li')).toHaveTextContent('Repeats')
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    act(() => useAudioQueue.getState().engine.ended())
    expect(playingIdOf(useAudioQueue.getState())).toBe(101)
    expect(trigger.closest('li')).not.toHaveTextContent('Repeats')
    act(() => useAudioQueue.getState().engine.ended())
    expect(playingIdOf(useAudioQueue.getState())).toBe(102)
  })

  it("opens a song's menu as a sheet under its name on a phone", async () => {
    const restore = atViewportWidth(390)
    try {
      renderPage()
      await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
      const trigger = screen.getByRole('button', { name: 'More for Airbag' })
      fireEvent.click(trigger)
      const sheet = screen.getByRole('dialog', { name: 'Airbag' })
      fireEvent.click(within(sheet).getByRole('radio', { name: 'Always' }))
      fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(trigger.closest('li')).toHaveTextContent('Always')
    } finally {
      restore()
    }
  })

  it('repeats the whole album', async () => {
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    const repeat = screen.getByRole('group', { name: 'Repeat this album' })
    fireEvent.click(within(repeat).getByRole('radio', { name: 'Always' }))
    fireEvent.click(screen.getByRole('button', { name: 'Play Paranoid Android' }))
    act(() => useAudioQueue.getState().engine.ended())
    expect(playingIdOf(useAudioQueue.getState())).toBe(101)
    expect(within(repeat).getByRole('radio', { name: 'Always' })).toBeChecked()
    fireEvent.click(within(repeat).getByRole('radio', { name: 'Off' }))
    act(() => useAudioQueue.getState().engine.ended())
    act(() => useAudioQueue.getState().engine.ended())
    expect(playingIdOf(useAudioQueue.getState())).toBeNull()
  })

  it('says when there is no such album', async () => {
    spyOn(api, 'getAlbum').mockRejectedValue(new ApiError({ status: 404, message: 'No album 7' }))
    renderPage()
    expect(await screen.findByText(/album/i)).toBeTruthy()
  })

  it('hands the album to Raven to download', async () => {
    const handoff = spyOn(ravenPlayer, 'open').mockImplementation(() => {})
    usePlayerPrefs.setState({ opensInRavenPlayer: true })
    try {
      renderPage()
      fireEvent.click(await screen.findByRole('button', { name: 'Download to Raven' }))
      expect(handoff).toHaveBeenCalledWith(
        `raven://download?server=${encodeURIComponent(window.location.origin)}&album=7`,
      )
    } finally {
      cleanup()
      usePlayerPrefs.setState({ opensInRavenPlayer: false })
    }
  })
  it('keeps its links in the music mode under /music', async () => {
    renderWithProviders({
      ui: (
        <Routes>
          <Route path="/music/albums/:id" element={<AlbumPage />} />
        </Routes>
      ),
      route: '/music/albums/7',
      libraries: [library({ id: 3, name: 'Music' })],
    })
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    expect(screen.getByRole('link', { name: 'Radiohead' })).toHaveAttribute(
      'href',
      '/music/artists/1',
    )
    expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('href', '/music/albums')
  })

  it('starts a radio from the album, and from one of its tracks', async () => {
    const radio = [track({ id: 201, title: 'Lucky' }), track({ id: 202, title: 'Let Down' })]
    const getRadio = spyOn(api, 'getRadio').mockResolvedValue(radio)
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    fireEvent.click(screen.getByRole('button', { name: 'Start radio' }))
    await waitFor(() => expect(useAudioQueue.getState().queue.items).toEqual([201, 202]))
    expect(getRadio).toHaveBeenCalledWith({ seed: { kind: 'album', id: 7 } })
    expect(useAudioQueue.getState().queue.source).toEqual({ kind: 'radio', id: 7, seed: 'album' })
    fireEvent.click(
      within(openMenu('Paranoid Android')).getByRole('button', { name: 'Start radio' }),
    )
    await waitFor(() =>
      expect(useAudioQueue.getState().queue.source).toEqual({
        kind: 'radio',
        id: 102,
        seed: 'track',
      }),
    )
    expect(getRadio).toHaveBeenLastCalledWith({ seed: { kind: 'track', id: 102 } })
  })

  it('says when a radio finds nothing, or cannot start', async () => {
    const getRadio = spyOn(api, 'getRadio').mockResolvedValue([])
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'OK Computer' })
    fireEvent.click(screen.getByRole('button', { name: 'Start radio' }))
    await waitFor(() =>
      expect(useToasts.getState().toasts.map((toast) => toast.message)).toContain(
        'The radio found nothing to play.',
      ),
    )
    getRadio.mockRejectedValue(new ApiError({ status: 503, message: 'Server busy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start radio' }))
    await waitFor(() =>
      expect(useToasts.getState().toasts.map((toast) => toast.message)).toContain(
        'The radio could not start: Server busy',
      ),
    )
    expect(useAudioQueue.getState().queue.items).toEqual([])
    useToasts.setState({ toasts: [] })
  })
})
