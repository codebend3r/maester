import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type ArtistDetails, MUSIC_SORTS, QUEUE_SOURCE_KINDS, sortedAlbums } from '@raven/core'
import { Route, Routes } from 'react-router-dom'
import { useAudioQueue } from '@raven/ui/headless'
import { api } from '@/lib/api'
import { ArtistPage } from '@/pages/ArtistPage/ArtistPage'
import { album, albumDetails, artist, artistDetails, track } from '@/test/music'
import { renderWithProviders } from '@/test/render'

const renderPage = () =>
  renderWithProviders({
    ui: (
      <Routes>
        <Route path="/artists/:id" element={<ArtistPage />} />
      </Routes>
    ),
    route: '/artists/1',
  })

const { playTracks } = useAudioQueue.getState()

// The album titles a section shows, in its order.
const titlesIn = (name: string): (string | null)[] =>
  within(screen.getByRole('region', { name }))
    .getAllByRole('link')
    .filter((link) => link.getAttribute('href')?.startsWith('/albums/') ?? false)
    .map((link) => link.textContent)

// A discography as an old server might answer it, in no order the page shows.
const discography = () =>
  artistDetails({
    albums: [
      album({ id: 7, title: 'OK Computer', sortTitle: 'OK Computer', releaseDate: '1997-05-21' }),
      album({
        id: 9,
        title: 'In Rainbows',
        sortTitle: 'In Rainbows',
        releaseDate: '2007-10-10',
        year: 2007,
        addedAt: '2026-02-03T12:00:00Z',
      }),
      album({ id: 10, title: 'Kid A', sortTitle: 'Kid A', releaseDate: '2000-10-02', year: 2000 }),
    ],
    appearsOn: [
      album({ id: 8, title: 'Now 40', sortTitle: 'Now 40', releaseDate: '1998-07-20', year: 1998 }),
      album({ id: 11, title: 'Help', sortTitle: 'Help', releaseDate: '1995-09-09', year: 1995 }),
      album({ id: 12, title: 'Romeo', sortTitle: 'Romeo', releaseDate: '2001-01-01', year: 2001 }),
    ],
  })

describe('ArtistPage', () => {
  beforeEach(() => {
    spyOn(api, 'getArtist').mockResolvedValue(
      artistDetails({
        artist: artist({ albumCount: 1, trackCount: 14 }),
        appearsOn: [
          album({ id: 8, title: 'Now 40', artists: [{ id: 5, name: 'Various Artists' }] }),
        ],
      }),
    )
    spyOn(api, 'getAlbum').mockImplementation(async (id) =>
      albumDetails({ album: album({ id }), tracks: [track({ id: id * 100 })] }),
    )
  })

  afterEach(() => {
    cleanup()
    mock.restore()
    // A spy on a store action is copied into every later state; put the real one back.
    useAudioQueue.setState({ playTracks })
  })

  it('shows the artist with their albums and what they appear on', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Radiohead' })).toBeTruthy()
    expect(screen.getByText('1 album · 14 tracks')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'OK Computer' })).toHaveAttribute('href', '/albums/7')
    expect(screen.getByRole('heading', { name: 'Appears on' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Now 40' })).toHaveAttribute('href', '/albums/8')
  })

  it('reads the albums when asked, then plays them in order or shuffles albums, features, or both', async () => {
    const spy = spyOn(useAudioQueue.getState(), 'playTracks')
    const getAlbum = spyOn(api, 'getAlbum')
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'Radiohead' })
    expect(getAlbum).not.toHaveBeenCalled()
    const press = async (name: string) => {
      const button = screen.getByRole('button', { name })
      await waitFor(() => expect(button).not.toBeDisabled())
      fireEvent.click(button)
    }
    await press('Play albums')
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith({
        tracks: [expect.objectContaining({ id: 700 })],
        source: { kind: QUEUE_SOURCE_KINDS.artist, id: 1 },
      }),
    )
    await press('Shuffle albums')
    await waitFor(() =>
      expect(spy).toHaveBeenLastCalledWith({
        tracks: [expect.objectContaining({ id: 700 })],
        source: { kind: QUEUE_SOURCE_KINDS.artist, id: 1 },
        isShuffled: true,
      }),
    )
    await press('Shuffle appears on')
    await waitFor(() =>
      expect(spy).toHaveBeenLastCalledWith({
        tracks: [expect.objectContaining({ id: 800 })],
        source: { kind: QUEUE_SOURCE_KINDS.artist, id: 1 },
        isShuffled: true,
      }),
    )
    await press('Shuffle all')
    await waitFor(() =>
      expect(spy).toHaveBeenLastCalledWith({
        tracks: [expect.objectContaining({ id: 700 }), expect.objectContaining({ id: 800 })],
        source: { kind: QUEUE_SOURCE_KINDS.artist, id: 1 },
        isShuffled: true,
      }),
    )
  })

  it('opens with both lists latest released first, each card dated by its release', async () => {
    spyOn(api, 'getArtist').mockResolvedValue(discography())
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'Radiohead' })
    expect(screen.getByRole('combobox', { name: 'Sort' })).toHaveValue('release')
    expect(screen.getByRole('button', { name: 'Reverse sort order' })).toHaveTextContent(
      'Descending',
    )
    expect(titlesIn('Albums')).toEqual(['In Rainbows', 'Kid A', 'OK Computer'])
    expect(titlesIn('Appears on')).toEqual(['Romeo', 'Now 40', 'Help'])
    expect(screen.getByText('Oct 10, 2007')).toBeInTheDocument()
  })

  it('sorts both lists by what is picked, in its usual direction, and reverses them', async () => {
    spyOn(api, 'getArtist').mockResolvedValue(discography())
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'Radiohead' })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Title')
    expect(titlesIn('Albums')).toEqual(['In Rainbows', 'Kid A', 'OK Computer'])
    expect(titlesIn('Appears on')).toEqual(['Help', 'Now 40', 'Romeo'])
    const reverse = screen.getByRole('button', { name: 'Reverse sort order' })
    expect(reverse).toHaveTextContent('Ascending')
    await userEvent.click(reverse)
    expect(reverse).toHaveTextContent('Descending')
    expect(titlesIn('Albums')).toEqual(['OK Computer', 'Kid A', 'In Rainbows'])
    expect(titlesIn('Appears on')).toEqual(['Romeo', 'Now 40', 'Help'])
  })

  it('offers every sort the Albums tab does, and dates the cards by the one picked', async () => {
    spyOn(api, 'getArtist').mockResolvedValue(discography())
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'Radiohead' })
    const sort = screen.getByRole('combobox', { name: 'Sort' })
    expect(within(sort).getAllByRole('option')).toHaveLength(Object.values(MUSIC_SORTS).length)
    await userEvent.selectOptions(sort, 'Date Added')
    expect(titlesIn('Albums')[0]).toBe('In Rainbows')
    expect(screen.getByText('Feb 3, 2026')).toBeInTheDocument()
    expect(screen.queryByText('Oct 10, 2007')).toBeNull()
  })

  it('deals a new random order each time Randomly is picked, with no direction to reverse', async () => {
    spyOn(api, 'getArtist').mockResolvedValue(discography())
    const deal = spyOn(Math, 'random').mockReturnValue(0.25)
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'Radiohead' })
    const sort = screen.getByRole('combobox', { name: 'Sort' })
    await userEvent.selectOptions(sort, 'Randomly')
    expect(screen.getByRole('button', { name: 'Reverse sort order' })).toBeDisabled()
    const first = titlesIn('Albums')
    expect(first).toEqual(
      sortedAlbums({ albums: discography().albums, sort: MUSIC_SORTS.random, seed: 250_000 }).map(
        ({ title }) => title,
      ),
    )
    deal.mockReturnValue(0.5)
    await userEvent.selectOptions(sort, 'Title')
    await userEvent.selectOptions(sort, 'Randomly')
    expect(titlesIn('Albums')).toEqual(
      sortedAlbums({ albums: discography().albums, sort: MUSIC_SORTS.random, seed: 500_000 }).map(
        ({ title }) => title,
      ),
    )
  })

  it('plays the albums in the order shown', async () => {
    spyOn(api, 'getArtist').mockResolvedValue(discography())
    const spy = spyOn(useAudioQueue.getState(), 'playTracks')
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'Radiohead' })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Title')
    fireEvent.click(screen.getByRole('button', { name: 'Play albums' }))
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith({
        tracks: [
          expect.objectContaining({ id: 900 }),
          expect.objectContaining({ id: 1000 }),
          expect.objectContaining({ id: 700 }),
        ],
        source: { kind: QUEUE_SOURCE_KINDS.artist, id: 1 },
      }),
    )
  })

  it('offers no sort where there is nothing to sort', async () => {
    spyOn(api, 'getArtist').mockResolvedValue(artistDetails({ albums: [], appearsOn: [] }))
    renderPage()
    await screen.findByText(/No albums of Radiohead's/)
    expect(screen.queryByRole('combobox', { name: 'Sort' })).toBeNull()
  })

  it('says why the albums could not be read', async () => {
    spyOn(api, 'getAlbum').mockRejectedValue(new Error('The server is away.'))
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'Radiohead' })
    fireEvent.click(screen.getByRole('button', { name: 'Play albums' }))
    expect((await screen.findByRole('alert')).textContent).toBe('The server is away.')
  })

  it('says when nothing of theirs can be seen', async () => {
    spyOn(api, 'getArtist').mockResolvedValue(artistDetails({ albums: [], appearsOn: [] }))
    renderPage()
    expect(await screen.findByText(/No albums of Radiohead's/)).toBeTruthy()
  })

  it('unmarks a favourite artist before the server answers', async () => {
    spyOn(api, 'getArtist').mockResolvedValue(artistDetails({ isFavourite: true }))
    const answer = Promise.withResolvers<ArtistDetails>()
    const mark = spyOn(api, 'setArtistFavourite').mockImplementation(() => answer.promise)
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'Radiohead' })
    const heart = screen.getByRole('button', { name: 'Favourite' })
    expect(heart).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(heart)
    await waitFor(() => expect(heart).toHaveAttribute('aria-pressed', 'false'))
    expect(mark).toHaveBeenCalledWith({ artistId: 1, favourite: false })
    answer.resolve(artistDetails({ isFavourite: false }))
  })
  it('starts a radio from the artist', async () => {
    const getRadio = spyOn(api, 'getRadio').mockResolvedValue([track({ id: 201 })])
    useAudioQueue.getState().clear()
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'Radiohead' })
    fireEvent.click(screen.getByRole('button', { name: 'Start radio from Radiohead' }))
    await waitFor(() =>
      expect(useAudioQueue.getState().queue.source).toEqual({
        kind: 'radio',
        id: 1,
        seed: 'artist',
      }),
    )
    expect(getRadio).toHaveBeenCalledWith({ seed: { kind: 'artist', id: 1 } })
    useAudioQueue.getState().clear()
  })

  it("goes back to the music mode's Home there", async () => {
    renderWithProviders({
      ui: (
        <Routes>
          <Route path="/music/artists/:id" element={<ArtistPage />} />
        </Routes>
      ),
      route: '/music/artists/1',
    })
    await screen.findByRole('heading', { level: 1, name: 'Radiohead' })
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/music')
    expect(screen.getByRole('link', { name: 'OK Computer' })).toHaveAttribute(
      'href',
      '/music/albums/7',
    )
  })
})
