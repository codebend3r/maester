import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { DATE_FORMATS, type DateFormat, MUSIC_SORTS, type MusicSort } from '@raven/core'
import { cleanup, screen } from '@testing-library/react'
import { AlbumGrid } from '@/components/AlbumGrid/AlbumGrid'
import { accountDataFor } from '@/lib/accountData'
import { fakeAccount, readyConfig } from '@/test/authClient'
import { album } from '@/test/music'
import { renderWithProviders } from '@/test/render'

const DISINTEGRATION = album({
  title: 'Disintegration',
  releaseDate: '1989-05-02',
  year: 1989,
  addedAt: '2026-03-04T12:00:00Z',
  playedAt: '2026-07-08T12:00:00Z',
  modifiedAt: '2026-09-10T12:00:00Z',
})

type KeepProps = { dateFormat: DateFormat }

// The signed-in account's kept preferences, as its database answers them.
const keep = ({ dateFormat }: KeepProps) =>
  spyOn(accountDataFor(readyConfig), 'readPreferences').mockResolvedValue({
    showPinServers: true,
    dateFormat,
  })

type DateCase = { sort: MusicSort; monthFirst: string; dayFirst: string }

const DATE_CASES: readonly DateCase[] = [
  { sort: MUSIC_SORTS.release, monthFirst: 'May 2, 1989', dayFirst: '2 May 1989' },
  { sort: MUSIC_SORTS.title, monthFirst: 'May 2, 1989', dayFirst: '2 May 1989' },
  { sort: MUSIC_SORTS.artist, monthFirst: 'May 2, 1989', dayFirst: '2 May 1989' },
  { sort: MUSIC_SORTS.year, monthFirst: 'May 2, 1989', dayFirst: '2 May 1989' },
  { sort: MUSIC_SORTS.plays, monthFirst: 'May 2, 1989', dayFirst: '2 May 1989' },
  { sort: MUSIC_SORTS.random, monthFirst: 'May 2, 1989', dayFirst: '2 May 1989' },
  { sort: MUSIC_SORTS.added, monthFirst: 'Mar 4, 2026', dayFirst: '4 Mar 2026' },
  { sort: MUSIC_SORTS.played, monthFirst: 'Jul 8, 2026', dayFirst: '8 Jul 2026' },
  { sort: MUSIC_SORTS.modified, monthFirst: 'Sep 10, 2026', dayFirst: '10 Sep 2026' },
]

// The lines under a card's cover: its title, its artists, and its date when it has one.
const linesOf = (container: HTMLElement): (string | null)[] =>
  Array.from(container.querySelectorAll('li > p'), (line) => line.textContent)

describe('AlbumGrid', () => {
  afterEach(() => {
    cleanup()
    mock.restore()
  })

  it.each(DATE_CASES)(
    'shows only the date a list sorted by $sort goes by, month first with no account',
    ({ sort, monthFirst }) => {
      const { container } = renderWithProviders({
        ui: <AlbumGrid albums={[DISINTEGRATION]} sort={sort} />,
      })
      expect(linesOf(container)).toEqual(['Disintegration', 'Radiohead', monthFirst])
    },
  )

  it.each(DATE_CASES)(
    "writes a list sorted by $sort's date the day first for an account that chose so",
    async ({ sort, dayFirst }) => {
      keep({ dateFormat: DATE_FORMATS.dayFirst })
      renderWithProviders({
        ui: <AlbumGrid albums={[DISINTEGRATION]} sort={sort} />,
        account: fakeAccount(),
      })
      expect(await screen.findByText(dayFirst)).toBeInTheDocument()
    },
  )

  it('shows the release date for a list in no order of its own', () => {
    const { container } = renderWithProviders({ ui: <AlbumGrid albums={[DISINTEGRATION]} /> })
    expect(linesOf(container)).toEqual(['Disintegration', 'Radiohead', 'May 2, 1989'])
  })

  it('shows the year alone for an album with no release date', () => {
    const { container } = renderWithProviders({
      ui: <AlbumGrid albums={[album({ releaseDate: null, year: 1997 })]} />,
    })
    expect(linesOf(container)).toEqual(['OK Computer', 'Radiohead', '1997'])
  })

  it('shows no date for an album never played in a list sorted by when each was played', () => {
    const { container } = renderWithProviders({
      ui: <AlbumGrid albums={[album({ releaseDate: '1997-05-21' })]} sort={MUSIC_SORTS.played} />,
    })
    expect(linesOf(container)).toEqual(['OK Computer', 'Radiohead'])
  })
})
