import { type MusicSort, plural } from '@raven/core'
import {
  ALBUMS_ORDER_PARAM,
  COUNTS_COPY,
  GENRE_PARAM,
  LIBRARY_PAGE_COPY,
  type ListOrder,
  albumsOfGenre,
  listOrderOf,
  matchingAlbums,
  openedGenreOf,
  openingAlbumsOrderOf,
  sortedAlbums,
} from '@raven/wren'
import { useState } from 'react'

import type { WrenClient } from '@/client'
import { useAllAlbums } from '@/music/listings'
import { useCollectionSearch } from '@/search/useCollectionSearch'

type UseAlbumsPageProps = {
  session: WrenClient
  // The address's parameters, as the app's router reads them.
  params: Readonly<Record<string, unknown>>
}

/**
 * Albums, the same on every Wren: every music library's, found by what is typed and put in the
 * order picked, both on the device. Opened from Home's See all, it starts in the order Home's
 * albums were in; opened from Genres, it holds that genre's albums alone, under its name.
 */
export const useAlbumsPage = ({ session, params }: UseAlbumsPageProps) => {
  const search = useCollectionSearch({
    placeholder: LIBRARY_PAGE_COPY.searchAlbums,
    none: LIBRARY_PAGE_COPY.noAlbums,
  })
  const [order, setOrder] = useState<ListOrder>(() =>
    openingAlbumsOrderOf(params[ALBUMS_ORDER_PARAM]),
  )
  const genre = openedGenreOf(params[GENRE_PARAM])
  const { albums, listing } = useAllAlbums({ session, search: '' })
  const inGenre = albumsOfGenre({ albums, genre })
  const shown = sortedAlbums({
    albums: matchingAlbums({ albums: inGenre, query: search.query }),
    order,
  })
  return {
    albums: shown,
    listing,
    search,
    count: listing.isRead ? plural({ n: shown.length, ...COUNTS_COPY.albums }) : null,
    title: genre ?? LIBRARY_PAGE_COPY.albums,
    // Whether it was opened on one genre, whose way back is Genres.
    isOneGenre: genre !== null,
    sort: order.sort,
    onSort: (sort: MusicSort) => setOrder(listOrderOf(sort)),
  }
}
