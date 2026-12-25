import { plural } from '@raven/core'
import { COUNTS_COPY, LIBRARY_PAGE_COPY, genresOf, matchingGenres } from '@raven/wren'

import type { WrenClient } from '@/client'
import { useAllAlbums } from '@/music/listings'
import { useCollectionSearch } from '@/search/useCollectionSearch'

/**
 * Genres, the same on every Wren: what every music library's albums are tagged with, by name,
 * found by what is typed.
 */
export const useGenresPage = (session: WrenClient) => {
  const search = useCollectionSearch({
    placeholder: LIBRARY_PAGE_COPY.searchGenres,
    none: LIBRARY_PAGE_COPY.noGenres,
  })
  const { albums, listing } = useAllAlbums({ session, search: '' })
  const genres = matchingGenres({ genres: genresOf(albums), query: search.query })
  return {
    genres,
    listing,
    search,
    count: listing.isRead ? plural({ n: genres.length, ...COUNTS_COPY.genres }) : null,
  }
}
