import { ARR_KINDS, type ArrKind } from '@/constants'
import { baseOf, letterOf } from '@/pathing'
import type { Item } from '@/types'

export const TV_KINDS = {
  tv: 'tv',
  anime: 'anime',
  mini: 'mini',
  sitcom: 'sitcom',
  documentary: 'documentary',
  animation: 'animation',
  kids: 'kids',
} as const
export type TvKind = (typeof TV_KINDS)[keyof typeof TV_KINDS]

export const MOVIE_KINDS = {
  movie: 'movie',
  documentary: 'documentary',
  family: 'family',
  anime: 'anime',
} as const
export type MovieKind = (typeof MOVIE_KINDS)[keyof typeof MOVIE_KINDS]

export type Destination = { root: string; isLettered: boolean }

// The library roots, as the instance sees them; Seerr's Requests folder is only the staging area.
export const TV_DESTINATIONS = {
  [TV_KINDS.tv]: { root: '/Vermithor/TV', isLettered: true },
  [TV_KINDS.anime]: { root: '/Vermithor/Anime Shows', isLettered: true },
  [TV_KINDS.mini]: { root: '/Vermithor/Mini-Series', isLettered: false },
  [TV_KINDS.sitcom]: { root: '/Syrax/Sitcoms', isLettered: false },
  [TV_KINDS.documentary]: { root: '/Meleys/Documentary Shows', isLettered: false },
  [TV_KINDS.animation]: { root: '/Balerion/Animation Shows', isLettered: false },
  [TV_KINDS.kids]: { root: '/Balerion/Kid Shows', isLettered: false },
} as const satisfies Record<TvKind, Destination>

export const MOVIE_DESTINATIONS = {
  [MOVIE_KINDS.movie]: { root: '/Meleys/Movies', isLettered: true },
  [MOVIE_KINDS.documentary]: { root: '/Vermithor/Documentaries', isLettered: false },
  [MOVIE_KINDS.family]: { root: '/Meleys/Family Movies', isLettered: true },
  [MOVIE_KINDS.anime]: { root: '/Meleys/Anime-Superhero Movies', isLettered: false },
} as const satisfies Record<MovieKind, Destination>

const GENRES = {
  anime: 'Anime',
  documentary: 'Documentary',
  children: 'Children',
  animation: 'Animation',
  miniSeries: 'Mini-Series',
  comedy: 'Comedy',
  family: 'Family',
  action: 'Action',
  adventure: 'Adventure',
  crime: 'Crime',
  thriller: 'Thriller',
} as const

const SITCOM_MAX_MINUTES = 35

type HasGenre = { item: Item; genre: string }

const has = ({ item, genre }: HasGenre): boolean => item.genres.includes(genre)

const isSitcom = (item: Item): boolean =>
  has({ item, genre: GENRES.comedy }) &&
  item.runtime >= 1 &&
  item.runtime <= SITCOM_MAX_MINUTES &&
  ![GENRES.action, GENRES.adventure, GENRES.crime, GENRES.thriller].some((genre) =>
    has({ item, genre }),
  )

// Every kind a show fits, in the order the library's rules rank them; `tv` is the fallback and never competes.
export const tvCandidates = (item: Item): TvKind[] => {
  const isDocumentary = has({ item, genre: GENRES.documentary })
  const matches: [TvKind, boolean][] = [
    [TV_KINDS.anime, (item.isAnimeType || has({ item, genre: GENRES.anime })) && !isDocumentary],
    [TV_KINDS.kids, has({ item, genre: GENRES.children })],
    [TV_KINDS.documentary, isDocumentary],
    [TV_KINDS.animation, has({ item, genre: GENRES.animation })],
    [TV_KINDS.mini, has({ item, genre: GENRES.miniSeries })],
    [TV_KINDS.sitcom, isSitcom(item)],
  ]
  return matches.flatMap(([kind, isMatch]) => (isMatch ? [kind] : []))
}

export const movieCandidates = (item: Item): MovieKind[] => {
  const matches: [MovieKind, boolean][] = [
    [MOVIE_KINDS.documentary, has({ item, genre: GENRES.documentary })],
    [MOVIE_KINDS.family, has({ item, genre: GENRES.family })],
    [MOVIE_KINDS.anime, has({ item, genre: GENRES.animation })],
  ]
  return matches.flatMap(([kind, isMatch]) => (isMatch ? [kind] : []))
}

// A movie is a documentary only when that is its first genre; as a later genre it is a docudrama and stays a movie.
export const firstMovieKind = (item: Item): MovieKind =>
  item.genres[0] === GENRES.documentary ? MOVIE_KINDS.documentary : MOVIE_KINDS.movie

export const firstTvKind = (item: Item): TvKind => tvCandidates(item)[0] ?? TV_KINDS.tv

const ARTICLE = /^(the|a|an) /i

type PathArgs = { kind: ArrKind; item: Item; destination: Destination }

// Where a title lands: its own folder name under the root, inside a letter folder when the root is lettered.
export const destinationPath = ({ kind, item, destination }: PathArgs): string => {
  const folder = baseOf(item.path)
  if (!destination.isLettered) return `${destination.root}/${folder}`
  const sortName = kind === ARR_KINDS.sonarr ? folder.replace(ARTICLE, '') : folder
  return `${destination.root}/${letterOf(sortName)}/${folder}`
}
