import { FAVOURITES_SHARED_COPY } from '@raven/ui/headless'

export const FAVOURITES_COPY = {
  ...FAVOURITES_SHARED_COPY,
  favourite: 'favourite',
  favourites: 'favourites',
  show: 'Show',
  artists: 'Artists',
  artistsLabel: 'Favourite artists',
  kinds: {
    shows: 'Shows',
    seasons: 'Seasons',
    movies: 'Movies',
    episodes: 'Episodes',
    other: 'Other videos',
    albums: 'Albums',
    artists: 'Artists',
  },
} as const
