import { type AlbumSummary, type Artist, MUSIC_SORTS, sortedAlbums } from '@raven/core'

// Albums of several libraries by title, as each library sorts its own.
export const albumsByTitle = (albums: readonly AlbumSummary[]): AlbumSummary[] =>
  sortedAlbums({ albums, sort: MUSIC_SORTS.title })

// Artists of several libraries, each once, by name as each library sorts its own.
export const artistsByName = (artists: readonly Artist[]): Artist[] =>
  [...new Map(artists.map((artist) => [artist.id, artist])).values()].toSorted((a, b) =>
    a.sortName.localeCompare(b.sortName),
  )
