import { type AlbumSummary, isString } from '@raven/core'

// The query parameter a genre's row names it in, so Albums opens on that genre alone.
export const GENRE_PARAM = 'genre'

// The genre Albums was opened on, or null for every album.
export const openedGenreOf = (genre: unknown): string | null =>
  isString(genre) && keyOf(genre) !== '' ? genre : null

// One tag often names several: "Hip-Hop/Rap", "Rock, Pop".
const SEPARATORS = /[,;/|]+/

// What spellings of one genre differ by: "Hip-Hop", "Hip Hop" and "hiphop".
const PUNCTUATION = /[\s._'’&+-]+/g

// A genre whatever its spelling.
const keyOf = (name: string): string => name.toLocaleLowerCase().replace(PUNCTUATION, '')

// The genres an album's tags name, each once under its key, as the tags spell it.
const spellingsOf = ({ genres = [] }: AlbumSummary): ReadonlyMap<string, string> =>
  new Map(
    genres
      .flatMap((tag) => tag.split(SEPARATORS))
      .map((name) => name.trim())
      .map((name) => [keyOf(name), name] as const)
      .filter(([key]) => key !== ''),
  )

// How many times each of `values` comes up.
const talliesOf = (values: readonly string[]): ReadonlyMap<string, number> =>
  values.reduce(
    (tallies, value) => tallies.set(value, (tallies.get(value) ?? 0) + 1),
    new Map<string, number>(),
  )

// One genre as its row shows it: the spelling most albums use, and how many albums it has.
export type Genre = { key: string; name: string; albumCount: number }

// Every genre the albums' tags name, by name, one for all its spellings.
export const genresOf = (albums: readonly AlbumSummary[]): Genre[] => {
  const found = albums.flatMap((album) => [...spellingsOf(album)])
  const counts = talliesOf(found.map(([key]) => key))
  const spellings = [...talliesOf(found.map(([, name]) => name))]
  // The rarest first, so the commonest spelling is the one the map is left with.
  const names = new Map(
    spellings.toSorted(([, a], [, b]) => a - b).map(([name]) => [keyOf(name), name]),
  )
  return [...names]
    .map(([key, name]) => ({ key, name, albumCount: counts.get(key) ?? 0 }))
    .toSorted((a, b) => a.name.localeCompare(b.name))
}

type AlbumsOfGenreProps = { albums: readonly AlbumSummary[]; genre: string | null }

// The albums `genre` is one of the genres of, however either spells it; every album for null.
export const albumsOfGenre = ({ albums, genre }: AlbumsOfGenreProps): readonly AlbumSummary[] => {
  if (genre === null) return albums
  const key = keyOf(genre)
  return albums.filter((album) => spellingsOf(album).has(key))
}

type MatchingGenresProps = { genres: readonly Genre[]; query: string }

// The genres `query` finds, however it spells them; every genre for none.
export const matchingGenres = ({ genres, query }: MatchingGenresProps): readonly Genre[] => {
  const needle = keyOf(query)
  return genres.filter(({ key }) => key.includes(needle))
}
