import { describe, expect, it, spyOn } from 'bun:test'
import {
  type AlbumSummary,
  DATE_FORMATS,
  MUSIC_SORTS,
  MUSIC_SORT_LABELS,
  type MusicSort,
  QUEUE_SOURCE_KINDS,
  albumCardDetail,
} from '@raven/core'
import {
  ARTIST_COPY,
  DETAIL_COPY,
  KIT_COPY,
  LIBRARY_PAGE_COPY,
  PLAYER_COPY,
  TRACK_MENU_COPY,
  FAILURE_COPY,
} from '@raven/wren'
import { QueryClient } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppRoutes } from '@/AppRoutes'
import { accountDataFor } from '@/lib/accountData'
import { albumPath, artistPath } from '@/routes'
import { readyConfig } from '@/test/authClient'
import {
  OK_COMPUTER,
  OK_COMPUTER_DATED_TILE,
  OK_COMPUTER_PAGE,
  RADIOHEAD,
  RADIOHEAD_PAGE,
  mockMusicAndWritesEach,
  mockQueueEach,
} from '@/test/music'
import { renderWithProviders, signedIn } from '@/test/render'
import { FORM_FACTORS, type FormFactor } from '@/theme/formFactor'

const ARTIST_URL = artistPath(RADIOHEAD.id)

const SOURCE = { kind: QUEUE_SOURCE_KINDS.artist, id: RADIOHEAD.id }

const mocked = mockMusicAndWritesEach()

type RenderArtistProps = { formFactor?: FormFactor }

// The app on the artist's page, once the artist is read.
const renderArtist = async ({ formFactor = FORM_FACTORS.phone }: RenderArtistProps = {}) => {
  renderWithProviders({ ui: <AppRoutes />, route: ARTIST_URL, formFactor })
  return screen.findByRole('heading', { level: 1, name: RADIOHEAD.name })
}

// The hero the artist's name sits in.
const heroOf = (name: HTMLElement): HTMLElement => {
  const hero = name.closest('header')
  if (hero === null) throw new Error('the name sits in no hero')
  return hero
}

describe('Artist', () => {
  const { playTracks, addToQueue } = mockQueueEach()

  it('names the artist with their counts, follows them, and opens one of their albums', async () => {
    await renderArtist()
    expect(screen.getByText('1 album · 3 songs')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: ARTIST_COPY.albums })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: ARTIST_COPY.appearsOn })).toBeNull()

    await userEvent.click(screen.getByRole('switch', { name: PLAYER_COPY.follow }))
    expect(mocked().writes.setArtistFavourite).toHaveBeenCalledWith({
      artistId: RADIOHEAD.id,
      favourite: true,
    })

    const tile = screen.getByRole('link', { name: OK_COMPUTER_DATED_TILE })
    expect(tile).toHaveAttribute('href', albumPath(OK_COMPUTER.id))
    expect(tile).toHaveTextContent(RADIOHEAD.name)
    expect(tile).toHaveTextContent(String(OK_COMPUTER.year))
    await userEvent.click(tile)
    expect(
      await screen.findByRole('heading', { level: 1, name: OK_COMPUTER.title }),
    ).toBeInTheDocument()
  })

  it('lists the albums of others they appear on, under their artists', async () => {
    const guest = { ...OK_COMPUTER, id: OK_COMPUTER.id + 1, title: 'Help' }
    mocked().music.getArtist.mockResolvedValue({
      ...RADIOHEAD_PAGE,
      albums: [],
      appearsOn: [guest],
    })
    await renderArtist()

    expect(screen.queryByRole('heading', { name: ARTIST_COPY.albums })).toBeNull()
    expect(screen.getByRole('heading', { name: ARTIST_COPY.appearsOn })).toBeInTheDocument()
    expect(
      screen.getByRole('link', {
        name: KIT_COPY.labelled({
          label: KIT_COPY.labelled({ label: guest.title, value: RADIOHEAD.name }),
          value: String(guest.year),
        }),
      }),
    ).toHaveTextContent(RADIOHEAD.name)
  })

  it("plays and shuffles the artist's albums, read as they are asked for", async () => {
    await renderArtist()
    expect(mocked().music.getAlbum).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: PLAYER_COPY.play }))
    await waitFor(() =>
      expect(playTracks).toHaveBeenCalledWith({
        tracks: OK_COMPUTER_PAGE.tracks,
        source: SOURCE,
        isShuffled: false,
      }),
    )
    expect(mocked().music.getAlbum).toHaveBeenCalledWith(OK_COMPUTER.id)

    await userEvent.click(screen.getByRole('button', { name: PLAYER_COPY.shuffle }))
    await waitFor(() =>
      expect(playTracks).toHaveBeenLastCalledWith({
        tracks: OK_COMPUTER_PAGE.tracks,
        source: SOURCE,
        isShuffled: true,
      }),
    )
  })

  it('says why their songs could not be read, and plays nothing', async () => {
    mocked().music.getAlbum.mockRejectedValue(new Error('raven is out of reach.'))
    await renderArtist()
    await userEvent.click(screen.getByRole('button', { name: PLAYER_COPY.play }))

    expect(await screen.findByText(FAILURE_COPY.failed)).toBeInTheDocument()
    expect(playTracks).not.toHaveBeenCalled()
  })

  it("adds the artist's songs to the queue from More, which offers no playlist", async () => {
    await renderArtist()
    await userEvent.click(screen.getByRole('button', { name: DETAIL_COPY.more }))
    const sheet = screen.getByRole('dialog', { name: RADIOHEAD.name })
    expect(within(sheet).queryByRole('button', { name: TRACK_MENU_COPY.addToPlaylist })).toBeNull()

    await userEvent.click(within(sheet).getByRole('button', { name: TRACK_MENU_COPY.addToQueue }))
    await waitFor(() => expect(addToQueue).toHaveBeenCalledWith(OK_COMPUTER_PAGE.tracks))
  })

  it('sets Play, Shuffle and Follow under the hero under 48rem', async () => {
    const hero = within(heroOf(await renderArtist({ formFactor: FORM_FACTORS.phone })))

    expect(hero.getByRole('button', { name: KIT_COPY.backAlone })).toBeInTheDocument()
    expect(hero.getByRole('button', { name: DETAIL_COPY.more })).toBeInTheDocument()
    expect(hero.queryByRole('button', { name: PLAYER_COPY.play })).toBeNull()
    expect(screen.getByRole('button', { name: PLAYER_COPY.play })).toBeInTheDocument()
  })

  it("sets them at the hero's foot from 48rem, over the albums", async () => {
    const hero = within(heroOf(await renderArtist({ formFactor: FORM_FACTORS.tablet })))

    expect(hero.getByRole('button', { name: PLAYER_COPY.play })).toBeInTheDocument()
    expect(hero.getByRole('button', { name: PLAYER_COPY.shuffle })).toBeInTheDocument()
    expect(hero.getByRole('switch', { name: PLAYER_COPY.follow })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: OK_COMPUTER_DATED_TILE })).toBeInTheDocument()
  })

  describe('the order of their albums', () => {
    const KID_A: AlbumSummary = {
      ...OK_COMPUTER,
      id: OK_COMPUTER.id + 1,
      title: 'Kid A',
      sortTitle: 'Kid A',
      year: 2000,
      releaseDate: '2000-10-02',
      addedAt: '2025-06-01T12:00:00Z',
    }
    const GUEST: AlbumSummary = { ...OK_COMPUTER, id: OK_COMPUTER.id + 2, title: 'Help' }
    const LATER_GUEST: AlbumSummary = { ...KID_A, id: OK_COMPUTER.id + 3, title: 'Later' }

    const sortButtonOf = (sort: MusicSort): string =>
      LIBRARY_PAGE_COPY.sortLabel(MUSIC_SORT_LABELS[sort])

    // The titles under a section's heading, in the order drawn.
    const titlesUnder = (heading: string): string[] => {
      const section = screen.getByRole('heading', { name: heading }).closest('section')
      if (section === null) throw new Error('the heading sits in no section')
      return within(section)
        .getAllByRole('link')
        .map((tile) => tile.getAttribute('aria-label') ?? '')
        .map((label) => label.split(',')[0] ?? '')
    }

    type PickProps = { from: MusicSort; to: MusicSort }

    const pick = async ({ from, to }: PickProps) => {
      await userEvent.click(screen.getByRole('button', { name: sortButtonOf(from) }))
      await userEvent.click(await screen.findByRole('radio', { name: MUSIC_SORT_LABELS[to] }))
    }

    const renderDiscography = async () => {
      mocked().music.getArtist.mockResolvedValue({
        ...RADIOHEAD_PAGE,
        albums: [OK_COMPUTER, KID_A],
        appearsOn: [GUEST, LATER_GUEST],
      })
      await renderArtist()
    }

    it('opens latest released first, and puts both lists in the order picked', async () => {
      await renderDiscography()
      expect(
        screen.getByRole('button', { name: sortButtonOf(MUSIC_SORTS.release) }),
      ).toBeInTheDocument()
      expect(titlesUnder(ARTIST_COPY.albums)).toEqual([KID_A.title, OK_COMPUTER.title])
      expect(titlesUnder(ARTIST_COPY.appearsOn)).toEqual([LATER_GUEST.title, GUEST.title])

      await pick({ from: MUSIC_SORTS.release, to: MUSIC_SORTS.year })
      expect(titlesUnder(ARTIST_COPY.albums)).toEqual([OK_COMPUTER.title, KID_A.title])
      expect(titlesUnder(ARTIST_COPY.appearsOn)).toEqual([GUEST.title, LATER_GUEST.title])

      await pick({ from: MUSIC_SORTS.year, to: MUSIC_SORTS.random })
      expect(titlesUnder(ARTIST_COPY.albums).toSorted()).toEqual([KID_A.title, OK_COMPUTER.title])
    })

    it('shows each album its artists and the date the order goes by, as the account writes dates', async () => {
      const format = DATE_FORMATS.dayFirst
      const read = spyOn(accountDataFor(readyConfig), 'readPreferences').mockResolvedValue({
        showPinServers: false,
        dateFormat: format,
      })
      mocked().music.getArtist.mockResolvedValue({ ...RADIOHEAD_PAGE, albums: [KID_A] })
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      signedIn({ client })
      renderWithProviders({ ui: <AppRoutes />, route: ARTIST_URL, authConfig: null, client })
      const tile = await screen.findByRole('link', { name: /^Kid A, Radiohead, 2 Oct 2000$/ })
      expect(tile).toHaveTextContent(RADIOHEAD.name)

      await pick({ from: MUSIC_SORTS.release, to: MUSIC_SORTS.added })
      const added = albumCardDetail({ album: KID_A, sort: MUSIC_SORTS.added, format }) ?? ''
      const sorted = await screen.findByRole('link', { name: `Kid A, Radiohead, ${added}` })
      expect(sorted).not.toHaveTextContent('2 Oct 2000')
      read.mockRestore()
    })

    it('has no sort for an artist with no albums', async () => {
      mocked().music.getArtist.mockResolvedValue({ ...RADIOHEAD_PAGE, albums: [], appearsOn: [] })
      await renderArtist()
      expect(screen.queryByRole('button', { name: sortButtonOf(MUSIC_SORTS.release) })).toBeNull()
    })
  })

  it('says so when the artist is not on the server', async () => {
    mocked().music.getArtist.mockRejectedValue(new Error('No such artist.'))
    renderWithProviders({ ui: <AppRoutes />, route: ARTIST_URL })

    expect(await screen.findByText('No such artist.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: KIT_COPY.backAlone })).toBeInTheDocument()
  })
})
