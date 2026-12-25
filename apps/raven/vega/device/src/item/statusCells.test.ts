import {
  type BingeState,
  type EpisodeSummary,
  ITEM_TYPES,
  type ItemDetails,
  type ItemType,
  type SeasonSummary,
  WATCH_TARGET_KINDS,
} from '@raven/core'
import { mediaItemFor, summaryFor } from '@raven/native/testing'
import { MARK_TONES } from '@raven/ui/itemStatus'
import { describe, expect, it } from 'bun:test'

import {
  FAVOURITE_TARGETS,
  STATUS_CELL_KINDS,
  type StatusCellKind,
  type StatusCells,
  statusCellsOf,
} from '@/item/statusCells'

const ID = 40

type DetailsForProps = { type: ItemType } & Partial<ItemDetails>

const detailsFor = ({ type, ...overrides }: DetailsForProps): ItemDetails => ({
  ...summaryFor({ id: ID, title: 'High Water', type }),
  tmdbId: '1',
  imdbId: null,
  originalTitle: null,
  tagline: null,
  summary: null,
  contentRating: null,
  released: null,
  ended: null,
  runtime: null,
  studio: null,
  studios: [],
  genres: [],
  logoVersion: null,
  favourite: null,
  userRating: null,
  aiMatch: null,
  credits: [],
  reviews: [],
  versions: [],
  children: [],
  libraryPictures: [],
  ...overrides,
})

type SeasonForProps = { id: number; episodeCount: number; watchedCount: number }

const seasonFor = ({ id, episodeCount, watchedCount }: SeasonForProps): SeasonSummary => ({
  ...summaryFor({ id, title: `Season ${id}` }),
  type: ITEM_TYPES.season,
  episodeCount,
  watchedCount,
  runtime: null,
})

type EpisodeForProps = { id: number; watched: boolean }

const episodeFor = ({ id, watched }: EpisodeForProps): EpisodeSummary => ({
  ...summaryFor({ id, title: `Episode ${id}` }),
  type: ITEM_TYPES.episode,
  summary: null,
  released: null,
  runtime: null,
  stillVersion: null,
  watched,
  primary: null,
})

const bingeOf = (ids: number[]): BingeState => ({ ids, historyIds: [], hasSeenTip: true })

const NO_BINGE = bingeOf([])

type CellOfProps<K extends StatusCellKind> = {
  kind: K
  item: ItemDetails
  binge?: BingeState | undefined
}

const isOfKind =
  <K extends StatusCellKind>(kind: K) =>
  (cell: StatusCells[StatusCellKind]): cell is StatusCells[K] =>
    cell.kind === kind

const cellOf = <K extends StatusCellKind>({
  kind,
  item,
  binge = NO_BINGE,
}: CellOfProps<K>): StatusCells[K] | undefined =>
  statusCellsOf({ item, binge }).find(isOfKind(kind))

const kindsOf = (item: ItemDetails) =>
  statusCellsOf({ item, binge: NO_BINGE }).map(({ kind }) => kind)

const SHOW = detailsFor({
  type: ITEM_TYPES.show,
  favourite: false,
  children: [
    seasonFor({ id: 1, episodeCount: 2, watchedCount: 2 }),
    seasonFor({ id: 2, episodeCount: 2, watchedCount: 0 }),
  ],
})

describe('statusCellsOf', () => {
  it('lists a show as Your rating, Watched, Binging, Favourite', () => {
    expect(kindsOf(SHOW)).toEqual([
      STATUS_CELL_KINDS.rating,
      STATUS_CELL_KINDS.watched,
      STATUS_CELL_KINDS.binging,
      STATUS_CELL_KINDS.favourite,
    ])
  })

  it('leaves Binging off a season, a film and an episode, and off a show until the list is read', () => {
    const withoutBinging = [
      STATUS_CELL_KINDS.rating,
      STATUS_CELL_KINDS.watched,
      STATUS_CELL_KINDS.favourite,
    ]
    const film = detailsFor({ type: ITEM_TYPES.movie, versions: [mediaItemFor()] })
    const episode = detailsFor({ type: ITEM_TYPES.episode, versions: [mediaItemFor()] })
    expect(kindsOf(detailsFor({ type: ITEM_TYPES.season, favourite: true }))).toEqual(
      withoutBinging,
    )
    expect(kindsOf(film)).toEqual(withoutBinging)
    expect(kindsOf(episode)).toEqual(withoutBinging)
    expect(statusCellsOf({ item: SHOW, binge: undefined }).map(({ kind }) => kind)).toEqual(
      withoutBinging,
    )
  })

  it('leaves Favourite off a title that cannot be one', () => {
    expect(kindsOf(detailsFor({ type: ITEM_TYPES.movie }))).toEqual([
      STATUS_CELL_KINDS.rating,
      STATUS_CELL_KINDS.watched,
    ])
  })
})

describe('Your rating', () => {
  it('reads Rate with none yet, and says Select rates it', () => {
    const cell = cellOf({ kind: STATUS_CELL_KINDS.rating, item: SHOW })
    expect(cell?.rating).toBeNull()
    expect(cell?.said).toBe('Your rating: none yet. Select to rate it.')
  })

  it('carries the rating, 0 included, and says Select changes it', () => {
    const rated = cellOf({ kind: STATUS_CELL_KINDS.rating, item: { ...SHOW, userRating: 90 } })
    expect(rated?.rating).toBe(90)
    expect(rated?.said).toBe('Your rating: 90 out of 100. Select to change it.')
    expect(
      cellOf({ kind: STATUS_CELL_KINDS.rating, item: { ...SHOW, userRating: 0 } })?.rating,
    ).toBe(0)
  })
})

describe('Watched', () => {
  type ShowWithProps = { watched: number; total: number }

  const showWith = ({ watched, total }: ShowWithProps): ItemDetails => ({
    ...SHOW,
    children: [seasonFor({ id: 1, episodeCount: total, watchedCount: watched })],
  })

  it('reads None, Some and All for a show, off, partly and on', () => {
    const cells = [0, 1, 2].map((watched) =>
      cellOf({ kind: STATUS_CELL_KINDS.watched, item: showWith({ watched, total: 2 }) }),
    )
    expect(cells.map((cell) => cell?.word)).toEqual(['None', 'Some', 'All'])
    expect(cells.map((cell) => cell?.tone)).toEqual([
      MARK_TONES.off,
      MARK_TONES.partial,
      MARK_TONES.on,
    ])
    expect(cells.map((cell) => cell?.percent)).toEqual([null, null, null])
  })

  it('marks the rest of a show watched, and takes the mark off one watched to the end', () => {
    const some = cellOf({ kind: STATUS_CELL_KINDS.watched, item: SHOW })
    const all = cellOf({
      kind: STATUS_CELL_KINDS.watched,
      item: showWith({ watched: 2, total: 2 }),
    })
    expect(some?.shouldMark).toBe(true)
    expect(some?.said).toBe('Watched: Some. Select to mark every episode watched.')
    expect(all?.shouldMark).toBe(false)
    expect(all?.said).toBe('Watched: All. Select to mark every episode unwatched.')
  })

  it('counts a season by its episodes on disk', () => {
    const season = detailsFor({
      type: ITEM_TYPES.season,
      children: [episodeFor({ id: 1, watched: true }), episodeFor({ id: 2, watched: false })],
    })
    expect(cellOf({ kind: STATUS_CELL_KINDS.watched, item: season })?.word).toBe('Some')
  })

  it('reads None for a show with nothing on disk', () => {
    const empty = cellOf({ kind: STATUS_CELL_KINDS.watched, item: { ...SHOW, children: [] } })
    expect(empty?.word).toBe('None')
  })

  it('reads No and Yes for a film or an episode', () => {
    const never = detailsFor({ type: ITEM_TYPES.episode, versions: [mediaItemFor()] })
    const watched = detailsFor({
      type: ITEM_TYPES.movie,
      versions: [mediaItemFor({ watched: true })],
    })
    const no = cellOf({ kind: STATUS_CELL_KINDS.watched, item: never })
    const yes = cellOf({ kind: STATUS_CELL_KINDS.watched, item: watched })
    expect(no).toMatchObject({ word: 'No', tone: MARK_TONES.off, percent: null, shouldMark: true })
    expect(no?.said).toBe('Watched: No. Select to mark it watched.')
    expect(yes).toMatchObject({
      word: 'Yes',
      tone: MARK_TONES.on,
      percent: null,
      shouldMark: false,
    })
    expect(yes?.said).toBe('Watched: Yes. Select to mark it unwatched.')
  })

  it('reads the percentage for a film or an episode stopped part way', () => {
    const item = detailsFor({
      type: ITEM_TYPES.episode,
      versions: [mediaItemFor({ position: 540, duration: 1200 })],
    })
    const cell = cellOf({ kind: STATUS_CELL_KINDS.watched, item })
    expect(cell).toMatchObject({
      word: '45%',
      tone: MARK_TONES.partial,
      percent: 45,
      shouldMark: true,
    })
    expect(cell?.said).toBe('Watched: 45%. Select to mark it watched.')
  })

  it('reads No, with no ring, for a video stopped under half a percent in', () => {
    const item = detailsFor({
      type: ITEM_TYPES.movie,
      versions: [mediaItemFor({ position: 5, duration: 1200 })],
    })
    expect(cellOf({ kind: STATUS_CELL_KINDS.watched, item })).toMatchObject({
      word: 'No',
      tone: MARK_TONES.off,
      percent: null,
    })
  })

  it('marks every file under a show or a season', () => {
    const season = detailsFor({ type: ITEM_TYPES.season })
    const target = { kind: WATCH_TARGET_KINDS.item, id: ID, libraryId: null }
    expect(cellOf({ kind: STATUS_CELL_KINDS.watched, item: SHOW })?.target).toEqual(target)
    expect(cellOf({ kind: STATUS_CELL_KINDS.watched, item: season })?.target).toEqual(target)
  })

  it("marks only the file a film's or an episode's page plays", () => {
    const versions = [mediaItemFor({ id: 8 }), mediaItemFor({ id: 9, position: 60 })]
    const targets = [ITEM_TYPES.movie, ITEM_TYPES.episode].map(
      (type) =>
        cellOf({ kind: STATUS_CELL_KINDS.watched, item: detailsFor({ type, versions }) })?.target,
    )
    const played = { kind: WATCH_TARGET_KINDS.media, id: 9 }
    expect(targets).toEqual([played, played])
  })

  it('reads Yes, not a percentage, for a watched video with a saved spot', () => {
    const item = detailsFor({
      type: ITEM_TYPES.movie,
      versions: [mediaItemFor({ position: 540, duration: 1200, watched: true })],
    })
    expect(cellOf({ kind: STATUS_CELL_KINDS.watched, item })).toMatchObject({
      word: 'Yes',
      percent: null,
    })
  })

  it('reads No for a video whose length is not known yet, and for a title with no file', () => {
    const unprobed = detailsFor({
      type: ITEM_TYPES.movie,
      versions: [mediaItemFor({ position: 540, duration: null })],
    })
    expect(cellOf({ kind: STATUS_CELL_KINDS.watched, item: unprobed })?.word).toBe('No')
    expect(
      cellOf({ kind: STATUS_CELL_KINDS.watched, item: detailsFor({ type: ITEM_TYPES.movie }) })
        ?.word,
    ).toBe('No')
  })
})

describe('Binging', () => {
  it('reads Off and turns on for a show the account is not binging', () => {
    const cell = cellOf({ kind: STATUS_CELL_KINDS.binging, item: SHOW })
    expect(cell).toMatchObject({ word: 'Off', tone: MARK_TONES.off, shouldSet: true })
    expect(cell?.said).toBe('Binging: Off. Select to start binging.')
  })

  it('reads On and turns off for one it is', () => {
    const cell = cellOf({ kind: STATUS_CELL_KINDS.binging, item: SHOW, binge: bingeOf([1, ID]) })
    expect(cell).toMatchObject({ word: 'On', tone: MARK_TONES.on, shouldSet: false })
    expect(cell?.said).toBe('Binging: On. Select to stop binging.')
  })

  it('does nothing once four other shows are taken, and says why', () => {
    const cell = cellOf({
      kind: STATUS_CELL_KINDS.binging,
      item: SHOW,
      binge: bingeOf([1, 2, 3, 4]),
    })
    expect(cell?.shouldSet).toBeNull()
    expect(cell?.said).toBe(
      'Binging: Off. You can binge up to four shows. Remove a show to make room for another.',
    )
  })

  it('still turns off a show that is one of the four', () => {
    const cell = cellOf({
      kind: STATUS_CELL_KINDS.binging,
      item: SHOW,
      binge: bingeOf([1, 2, 3, ID]),
    })
    expect(cell?.shouldSet).toBe(false)
  })
})

describe('Favourite', () => {
  it("sets a show's or a season's own favourite", () => {
    const off = cellOf({ kind: STATUS_CELL_KINDS.favourite, item: SHOW })
    const on = cellOf({ kind: STATUS_CELL_KINDS.favourite, item: { ...SHOW, favourite: true } })
    expect(off).toMatchObject({
      tone: MARK_TONES.off,
      shouldSet: true,
      target: { kind: FAVOURITE_TARGETS.item, id: ID },
    })
    expect(off?.said).toBe('Favourite: No. Select to add it to your favourites.')
    expect(on).toMatchObject({ tone: MARK_TONES.on, shouldSet: false })
    expect(on?.said).toBe('Favourite: Yes. Select to remove it from your favourites.')
  })

  it("sets the file's favourite for a film or an episode", () => {
    const item = detailsFor({
      type: ITEM_TYPES.movie,
      versions: [mediaItemFor({ id: 9, favourite: true })],
    })
    expect(cellOf({ kind: STATUS_CELL_KINDS.favourite, item })).toMatchObject({
      tone: MARK_TONES.on,
      shouldSet: false,
      target: { kind: FAVOURITE_TARGETS.media, id: 9 },
    })
  })
})
