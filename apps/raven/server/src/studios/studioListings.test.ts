import { ITEM_TYPES, LIBRARY_KINDS, type MatchItemType } from '@raven/core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MIGRATION_074 } from '@/db/migrations/migration074CreateItemStudios'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { MediaIndex } from '@/media/mediaIndex'
import { BLANK_ITEM } from '@/metadata/tmdbShapes'
import { StudioListings } from '@/studios/studioListings'
import { testDatabase } from '@/test/database'
import { TEST_ACCOUNTS, pictureVersionsOf, repositories } from '@/test/repositories'

describe('studios', () => {
  const database = testDatabase('raven-studios-')
  const state = { movies: 0, moreMovies: 0, tv: 0 }

  const listings = (): StudioListings => {
    const { studios, media } = repositories(database.get())
    return new StudioListings(studios, media, pictureVersionsOf(database.get()), database.get())
  }

  type TitleLibraryKind = typeof LIBRARY_KINDS.movies | typeof LIBRARY_KINDS.shows

  const addLibrary = (kind: TitleLibraryKind): number =>
    new LibrariesRepository(database.get()).create({
      name: kind,
      paths: [`/${kind}`],
      settings: { kind },
    }).id

  type AddFileProps = { libraryId: number; itemId: number; name: string }

  const addFile = ({ libraryId, itemId, name }: AddFileProps): void => {
    const id = new MediaIndex(database.get()).insert({
      libraryId,
      kind: LIBRARY_KINDS.movies,
      file: { path: `/${libraryId}/${name}.mkv`, root: `/${libraryId}`, size: 1000, mtimeMs: 1 },
    })
    repositories(database.get()).metadata.link({ mediaIds: [id], itemIds: [itemId] })
  }

  type AddTitleProps = { title: string; year: number; studios: string[]; libraryIds: number[] }

  type SaveProps = AddTitleProps & { type: MatchItemType }

  const save = ({ title, year, studios, type }: SaveProps): number =>
    repositories(database.get()).metadata.save({
      item: { ...BLANK_ITEM, type, tmdbId: title, number: null, title, year, studios },
    })

  const addMovie = (movie: AddTitleProps): number => {
    const itemId = save({ ...movie, type: ITEM_TYPES.movie })
    movie.libraryIds.forEach((libraryId) => addFile({ libraryId, itemId, name: movie.title }))
    return itemId
  }

  // A show with one season of one episode.
  const addShow = (show: AddTitleProps): number => {
    const { metadata } = repositories(database.get())
    const showId = save({ ...show, type: ITEM_TYPES.show })
    const seasonId = metadata.save({
      item: {
        ...BLANK_ITEM,
        type: ITEM_TYPES.season,
        tmdbId: `${show.title}-1`,
        number: 1,
        title: 'Season 1',
      },
      parentId: showId,
    })
    const episodeId = metadata.save({
      item: {
        ...BLANK_ITEM,
        type: ITEM_TYPES.episode,
        tmdbId: `${show.title}-1-1`,
        number: 1,
        title: 'Pilot',
      },
      parentId: seasonId,
    })
    show.libraryIds.forEach((libraryId) =>
      addFile({ libraryId, itemId: episodeId, name: show.title }),
    )
    return showId
  }

  const counts = (libraryIds: readonly number[]) =>
    listings()
      .list(libraryIds)
      .map(({ key, shows, movies }) => [key, shows, movies])

  beforeEach(async () => {
    await database.open()
    state.movies = addLibrary(LIBRARY_KINDS.movies)
    state.moreMovies = addLibrary(LIBRARY_KINDS.movies)
    state.tv = addLibrary(LIBRARY_KINDS.shows)
  })

  afterEach(() => database.close())

  it('counts the shows and movies of each studio, by name, over the libraries asked for', () => {
    addMovie({
      title: 'Roma',
      year: 2018,
      studios: ['Esperanto Filmoj', 'Netflix'],
      libraryIds: [state.movies],
    })
    addMovie({
      title: 'Heat',
      year: 1995,
      studios: ['Regency', 'Warner Bros. Pictures'],
      libraryIds: [state.movies],
    })
    addShow({ title: 'Dark', year: 2017, studios: ['Netflix'], libraryIds: [state.tv] })

    expect(counts([state.movies, state.moreMovies, state.tv])).toEqual([
      ['netflix', 1, 1],
      ['warner-bros', 0, 1],
    ])
    expect(counts([state.tv])).toEqual([['netflix', 1, 0]])
    expect(listings().count([state.movies])).toBe(2)
    expect(counts([])).toEqual([])
  })

  it('shows the copy of the library that got a movie first, whichever library is older', () => {
    addMovie({
      title: 'Roma',
      year: 2018,
      studios: ['Netflix'],
      libraryIds: [state.moreMovies, state.movies],
    })
    const libraryIds = [state.movies, state.moreMovies]
    const page = listings().titles({ key: 'netflix', libraryIds, account: TEST_ACCOUNTS.a })

    expect(page?.movies.map((movie) => movie.libraryId)).toEqual([state.moreMovies])
  })

  it('counts and lists a movie two libraries hold once', () => {
    addMovie({
      title: 'Roma',
      year: 2018,
      studios: ['Netflix'],
      libraryIds: [state.movies, state.moreMovies],
    })
    const libraryIds = [state.movies, state.moreMovies]
    expect(counts(libraryIds)).toEqual([['netflix', 0, 1]])
    const page = listings().titles({ key: 'netflix', libraryIds, account: TEST_ACCOUNTS.a })
    expect(page?.movies.map((movie) => movie.libraryId)).toEqual([state.movies])
  })

  it("lists a studio's titles from every library, the newest first, and none of another's", () => {
    addMovie({ title: 'Roma', year: 2018, studios: ['Netflix'], libraryIds: [state.movies] })
    addMovie({
      title: 'Glass Onion',
      year: 2022,
      studios: ['Netflix'],
      libraryIds: [state.moreMovies],
    })
    addMovie({ title: 'Heat', year: 1995, studios: ['Regency'], libraryIds: [state.movies] })
    addShow({ title: 'Dark', year: 2017, studios: ['Netflix'], libraryIds: [state.tv] })
    addShow({ title: 'Arcane', year: 2021, studios: ['Netflix'], libraryIds: [state.tv] })

    const page = listings().titles({
      key: 'netflix',
      libraryIds: [state.movies, state.moreMovies, state.tv],
      account: TEST_ACCOUNTS.a,
    })
    expect(page?.studio).toMatchObject({ name: 'Netflix', shows: 2, movies: 2 })
    expect(page?.shows.map((entry) => entry.show.title)).toEqual(['Arcane', 'Dark'])
    expect(page?.movies.map((movie) => movie.item?.title)).toEqual(['Glass Onion', 'Roma'])
  })

  it('has no page for a studio with no title in the libraries asked for', () => {
    addShow({ title: 'Dark', year: 2017, studios: ['Netflix'], libraryIds: [state.tv] })
    const titlesIn = (libraryIds: readonly number[]) =>
      listings().titles({ key: 'netflix', libraryIds, account: TEST_ACCOUNTS.a })
    expect(titlesIn([state.movies])).toBeNull()
    expect(titlesIn([state.tv])).not.toBeNull()
  })

  it('draws a well-known studio by its logo, and any other by its name alone', () => {
    const roma = addMovie({
      title: 'Roma',
      year: 2018,
      studios: ['Netflix'],
      libraryIds: [state.movies],
    })
    const small = addMovie({
      title: 'Small',
      year: 2019,
      studios: ['Night Shift'],
      libraryIds: [state.movies],
    })
    expect(listings().marksOf(roma)).toEqual([
      {
        key: 'netflix',
        name: 'Netflix',
        tint: expect.stringMatching(/^#/),
        logo: { version: expect.any(String), aspect: expect.any(Number) },
      },
    ])
    expect(listings().marksOf(small)).toEqual([
      { key: '~nightshift', name: 'Night Shift', tint: null, logo: null },
    ])
  })

  it('starts titles stored before studios were kept with the one they had, due to be asked for', () => {
    const { studios } = repositories(database.get())
    const itemId = addMovie({
      title: 'Roma',
      year: 2018,
      studios: ['Netflix'],
      libraryIds: [state.movies],
    })
    expect(studios.unchecked()).toEqual([])

    database.get().db.exec(
      `DROP TABLE item_studios; ALTER TABLE items DROP COLUMN studios_checked;
         UPDATE items SET studio = 'Esperanto Filmoj'; ${MIGRATION_074}`,
    )
    expect(studios.names([itemId])).toEqual(new Map([[itemId, ['Esperanto Filmoj']]]))
    expect(studios.unchecked()).toEqual([{ id: itemId, type: ITEM_TYPES.movie, tmdbId: 'Roma' }])

    studios.replace({ itemId, names: ['Esperanto Filmoj', 'Netflix'] })
    expect(studios.unchecked()).toEqual([])
    expect(counts([state.movies])).toEqual([['netflix', 0, 1]])
  })
})
