import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import {
  ADMIN_LOCK_STATES,
  HERO_PICK_KINDS,
  HERO_TYPES,
  type Hero,
  type HeroCuration,
  type HeroCurationChange,
  type HeroEntry,
  type HeroPick,
  heroPickOf,
  isSameVersion,
} from '@raven/core'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api } from '@/lib/api'
import { CuratePage } from '@/pages/CuratePage/CuratePage'
import { fakeAccount } from '@/test/authClient'
import { heroMovie, library } from '@/test/fixtures'
import { album, musicLibrary } from '@/test/music'
import { renderWithProviders } from '@/test/render'

const FILMS = library({ id: 2, name: 'Films' })
const MUSIC = musicLibrary({ id: 4, name: 'Music' })
const LIBRARIES = [FILMS, MUSIC]

const brat: HeroEntry = {
  libraryId: MUSIC.id,
  type: HERO_TYPES.albums,
  album: album({
    id: 31,
    libraryId: MUSIC.id,
    title: 'Brat',
    artists: [{ id: 9, name: 'Charli XCX' }],
    coverVersion: 'c31',
  }),
  line: 'Charli XCX',
}

type CurationOfProps = { entries: Hero; isCurated?: boolean; limit?: number }

const curationOf = ({ entries, isCurated = true, limit = 10 }: CurationOfProps): HeroCuration => ({
  isCurated,
  entries,
  limit,
})

const STEPS = heroMovie({ itemId: 1, title: 'Steps' })
const HEAT = heroMovie({ itemId: 2, title: 'Heat' })
const MATRIX = heroMovie({ itemId: 3, title: 'The Matrix' })

// The Matrix's other file: the same movie in another quality.
const MATRIX_4K: HeroEntry =
  MATRIX.type === HERO_TYPES.media
    ? { ...MATRIX, media: { ...MATRIX.media, id: 4003, width: 3840, height: 2160 } }
    : MATRIX

const KNOWN = [STEPS, HEAT, MATRIX, MATRIX_4K, brat]

// A movie's pick as Curate sends it: the title, and the file the row shows.
const filePick = (itemId: number): HeroPick => ({
  kind: HERO_PICK_KINDS.item,
  id: itemId,
  mediaId: itemId + 1000,
  libraryId: 2,
})

const lineup = () => screen.getByRole('list', { name: 'Lineup' })

const titlesInLineup = () =>
  within(lineup())
    .getAllByRole('listitem')
    .map((row) => row.querySelector('span span')?.textContent ?? '')

describe('CuratePage', () => {
  const spies = {
    read: spyOn(api, 'getHeroCuration'),
    set: spyOn(api, 'setHeroCuration'),
    search: spyOn(api, 'searchHeroCandidates'),
  }

  type OpenProps = { curation: HeroCuration }

  // A fake server: it keeps the lineup it is sent, and answers the newest releases for none.
  const open = ({ curation }: OpenProps) => {
    const kept = { curation }
    spies.read.mockImplementation(async () => kept.curation)
    spies.set.mockImplementation(async ({ picks }: HeroCurationChange) => {
      const entries = picks.flatMap((pick) =>
        KNOWN.filter((entry) => {
          const known = heroPickOf(entry)
          return known !== null && isSameVersion({ a: known, b: pick })
        }),
      )
      kept.curation =
        entries.length === 0
          ? { ...curation, isCurated: false }
          : { ...curation, isCurated: true, entries }
      return kept.curation
    })
    renderWithProviders({ ui: <CuratePage />, libraries: LIBRARIES })
  }

  afterEach(() => {
    cleanup()
    spies.read.mockReset()
    spies.set.mockReset()
    spies.search.mockReset()
  })

  it('tells a member they are not authorized, and asks the server nothing', () => {
    renderWithProviders({ ui: <CuratePage />, account: fakeAccount(), adminLock: null })
    expect(
      screen.getByRole('heading', { name: "You're not authorized to see this page" }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/')
    expect(spies.read).not.toHaveBeenCalled()
  })

  it('tells a viewer held by the admin lock the same, in the same words', () => {
    renderWithProviders({
      ui: <CuratePage />,
      adminLock: { state: ADMIN_LOCK_STATES.on, available: true },
    })
    expect(
      screen.getByRole('heading', { name: "You're not authorized to see this page" }),
    ).toBeInTheDocument()
    expect(spies.read).not.toHaveBeenCalled()
  })

  it('shows the newest releases as the lineup while nothing is curated', async () => {
    open({ curation: curationOf({ entries: [STEPS, brat], isCurated: false }) })
    expect(await screen.findByText('Newest releases, 2 of 10')).toBeInTheDocument()
    expect(titlesInLineup()).toEqual(['Steps', 'Brat'])
    expect(within(lineup()).getByText('Album · Charli XCX · Music')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back to newest releases' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Featured' })).toBeInTheDocument()
  })

  it('makes the newest releases its own on the first change, keeping the rest', async () => {
    open({ curation: curationOf({ entries: [STEPS, HEAT, brat], isCurated: false }) })
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Heat from the hero' }))
    expect(spies.set).toHaveBeenCalledWith({
      picks: [filePick(1), { kind: HERO_PICK_KINDS.album, id: 31 }],
    })
    expect(titlesInLineup()).toEqual(['Steps', 'Brat'])
    expect(await screen.findByText('Curated, 2 of 10')).toBeInTheDocument()
  })

  it('moves a title down and up a place', async () => {
    open({ curation: curationOf({ entries: [STEPS, HEAT, MATRIX] }) })
    await userEvent.click(await screen.findByRole('button', { name: 'Move Steps down' }))
    expect(titlesInLineup()).toEqual(['Heat', 'Steps', 'The Matrix'])
    expect(spies.set).toHaveBeenLastCalledWith({
      picks: [2, 1, 3].map(filePick),
    })
    expect(screen.getByRole('button', { name: 'Move Heat up' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move The Matrix down' })).toBeDisabled()
  })

  it('searches for media to showcase, and adds what is picked to the end', async () => {
    spies.search.mockImplementation(async () => [MATRIX, STEPS])
    open({ curation: curationOf({ entries: [STEPS] }) })
    await userEvent.type(
      await screen.findByPlaceholderText('Search for media to showcase'),
      'matrix{Enter}',
    )
    const results = await screen.findByRole('list', { name: 'Titles matching matrix' })
    expect(spies.search).toHaveBeenCalledWith('matrix')
    expect(within(results).getByRole('button', { name: 'In the hero' })).toBeDisabled()
    await userEvent.click(
      within(results).getByRole('button', { name: 'Showcase The Matrix in 1080p from Films' }),
    )
    expect(spies.set).toHaveBeenCalledWith({ picks: [1, 3].map(filePick) })
    expect(titlesInLineup()).toEqual(['Steps', 'The Matrix'])
  })

  it('lists a movie once for each quality, and swaps the one in the hero for the one picked', async () => {
    spies.search.mockImplementation(async () => [MATRIX_4K, MATRIX])
    open({ curation: curationOf({ entries: [MATRIX, STEPS], limit: 2 }) })
    await userEvent.type(
      await screen.findByPlaceholderText('Search for media to showcase'),
      'matrix{Enter}',
    )
    const results = await screen.findByRole('list', { name: 'Titles matching matrix' })
    expect(within(results).getByLabelText('Video resolution: 4K')).toBeInTheDocument()
    expect(within(results).getByRole('button', { name: 'In the hero' })).toBeDisabled()
    // The hero is full, yet the other quality takes the place the movie already holds.
    await userEvent.click(
      within(results).getByRole('button', { name: 'Showcase The Matrix in 4K from Films' }),
    )
    expect(spies.set).toHaveBeenCalledWith({
      picks: [{ kind: HERO_PICK_KINDS.item, id: 3, mediaId: 4003, libraryId: 2 }, filePick(1)],
    })
    expect(titlesInLineup()).toEqual(['The Matrix', 'Steps'])
  })

  it('lays the finds over the page, and puts them away on Escape or a press elsewhere', async () => {
    spies.search.mockImplementation(async () => [MATRIX])
    open({ curation: curationOf({ entries: [STEPS] }) })
    const field = await screen.findByPlaceholderText('Search for media to showcase')
    await userEvent.type(field, 'matrix{Enter}')
    expect(await screen.findByRole('list', { name: 'Titles matching matrix' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('list', { name: 'Titles matching matrix' })).toBeNull()
    expect(field).toHaveValue('matrix')
    await userEvent.type(field, 'x{Enter}')
    expect(await screen.findByRole('list', { name: 'Titles matching matrixx' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('heading', { name: 'Lineup' }))
    expect(screen.queryByRole('list', { name: 'Titles matching matrixx' })).toBeNull()
  })

  it('holds back a find while the hero is full', async () => {
    spies.search.mockImplementation(async () => [MATRIX])
    open({ curation: curationOf({ entries: [STEPS, HEAT], limit: 2 }) })
    await userEvent.type(
      await screen.findByPlaceholderText('Search for media to showcase'),
      'matrix{Enter}',
    )
    expect(
      await screen.findByRole('button', { name: 'Showcase The Matrix in 1080p from Films' }),
    ).toBeDisabled()
  })

  it('says when a search finds nothing the hero can show', async () => {
    spies.search.mockImplementation(async () => [])
    open({ curation: curationOf({ entries: [STEPS] }) })
    await userEvent.type(
      await screen.findByPlaceholderText('Search for media to showcase'),
      'zzz{Enter}',
    )
    expect(await screen.findByText('Nothing the hero can show matches "zzz".')).toBeInTheDocument()
  })

  it('goes back to the newest releases', async () => {
    open({ curation: curationOf({ entries: [STEPS, HEAT] }) })
    await userEvent.click(await screen.findByRole('button', { name: 'Back to newest releases' }))
    expect(spies.set).toHaveBeenCalledWith({ picks: [] })
  })

  it('puts the lineup back and says why when the server refuses a change', async () => {
    open({ curation: curationOf({ entries: [STEPS, HEAT] }) })
    spies.set.mockImplementation(async () => {
      throw new Error('The hero holds at most 10 titles; take one out first.')
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Move Steps down' }))
    await waitFor(() => expect(titlesInLineup()).toEqual(['Steps', 'Heat']))
  })
})
