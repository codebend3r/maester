import { albumCardDate, plural } from '@raven/core'
import {
  ALBUMS_ORDER_PARAM,
  COUNTS_COPY,
  LIBRARY_PAGE_COPY,
  type ListOrder,
  listOrderOf,
  matchingAlbums,
  openingAlbumsOrderOf,
  sortedAlbums,
} from '@raven/wren'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlbumGrid } from '@/components/AlbumGrid/AlbumGrid'
import { ListNotice } from '@/components/ListNotice/ListNotice'
import { LIST_SHAPES } from '@/components/ListSkeleton/ListSkeleton'
import { useDateFormat } from '@/lib/dateFormat'
import { CollectionHeader } from '@/screens/Collection/CollectionHeader'
import { CoverSizeButton } from '@/screens/Collection/CoverSizeButton'
import { SortButton } from '@/screens/Collection/SortButton'
import { Page } from '@/shell/Page/Page'
import { useWrenPrefs } from '@/stores/wrenPrefs'
import styles from '@/screens/Collection/Collection.module.scss'
import { useAllAlbums, useCollectionSearch } from '@raven/wren-data'
import { wrenClient } from '@/lib/wrenClient'

/**
 * Albums: every music library's, found by what is typed and put in Raven's order picked, both in
 * the browser, as a grid of as many covers a row as the cover size picked allows. Each tile shows
 * the date its order goes by, as the account writes dates.
 */
export function AlbumsCollection() {
  const search = useCollectionSearch({
    placeholder: LIBRARY_PAGE_COPY.searchAlbums,
    none: LIBRARY_PAGE_COPY.noAlbums,
  })
  // Opened from Home's See all, it starts in the order Home's albums were in.
  const [params] = useSearchParams()
  const [order, setOrder] = useState<ListOrder>(() =>
    openingAlbumsOrderOf(params.get(ALBUMS_ORDER_PARAM)),
  )
  const coverSize = useWrenPrefs((state) => state.coverSize)
  const format = useDateFormat()
  const { albums, listing } = useAllAlbums({ session: wrenClient, search: '' })
  const shown = sortedAlbums({ albums: matchingAlbums({ albums, query: search.query }), order })
  const count = listing.isRead ? plural({ n: shown.length, ...COUNTS_COPY.albums }) : null
  return (
    <Page className={styles.grid}>
      <CollectionHeader
        count={count}
        search={search.field}
        title={LIBRARY_PAGE_COPY.albums}
        tools={
          <>
            <SortButton onSort={(sort) => setOrder(listOrderOf(sort))} sort={order.sort} />
            <CoverSizeButton />
          </>
        }
      />
      {shown.length === 0 && (
        <ListNotice empty={search.empty} listing={listing} shape={LIST_SHAPES.tiles} />
      )}
      <AlbumGrid
        albums={shown}
        detailOf={(album) => albumCardDate({ album, sort: order.sort, format })}
        tileSize={coverSize}
      />
    </Page>
  )
}
