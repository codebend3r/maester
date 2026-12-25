import { describe, expect, it } from 'bun:test'

import { albumsOfGenre, genresOf, matchingGenres, openedGenreOf } from '@/library/genres'
import { OK_COMPUTER } from '@/testing'

type TaggedProps = { id: number; genres?: string[] }

const tagged = ({ id, genres }: TaggedProps) => ({ ...OK_COMPUTER, id, genres })

const ALBUMS = [
  tagged({ id: 1, genres: ['Hip-Hop'] }),
  tagged({ id: 2, genres: ['Hip-Hop/Rap'] }),
  tagged({ id: 3, genres: ['Hip Hop', 'hip-hop', 'R&B'] }),
  tagged({ id: 4, genres: ['Rock, Pop'] }),
  tagged({ id: 5, genres: [' ; '] }),
  // An older server says nothing of genres.
  tagged({ id: 6 }),
]

describe('genresOf', () => {
  it('lists each genre once by name, in its commonest spelling, with its albums counted once', () => {
    expect(genresOf(ALBUMS)).toEqual([
      { key: 'hiphop', name: 'Hip-Hop', albumCount: 3 },
      { key: 'pop', name: 'Pop', albumCount: 1 },
      { key: 'rb', name: 'R&B', albumCount: 1 },
      { key: 'rap', name: 'Rap', albumCount: 1 },
      { key: 'rock', name: 'Rock', albumCount: 1 },
    ])
  })
})

describe('albumsOfGenre', () => {
  it('finds a genre inside a tag of several and in any spelling', () => {
    const found = albumsOfGenre({ albums: ALBUMS, genre: 'Hip Hop' })
    expect(found.map(({ id }) => id)).toEqual([1, 2, 3])
  })

  it('keeps every album with no genre opened', () => {
    expect(albumsOfGenre({ albums: ALBUMS, genre: null })).toEqual(ALBUMS)
  })
})

describe('matchingGenres', () => {
  it('finds a genre however it is typed, and every one for nothing typed', () => {
    const genres = genresOf(ALBUMS)
    expect(matchingGenres({ genres, query: 'hip hop' }).map(({ name }) => name)).toEqual([
      'Hip-Hop',
    ])
    expect(matchingGenres({ genres, query: '' })).toEqual(genres)
  })
})

describe('openedGenreOf', () => {
  it('reads the genre an address names, and none from anything else', () => {
    expect(openedGenreOf('R&B')).toBe('R&B')
    expect(openedGenreOf(undefined)).toBeNull()
    expect(openedGenreOf('')).toBeNull()
    expect(openedGenreOf(['Rock'])).toBeNull()
  })
})
