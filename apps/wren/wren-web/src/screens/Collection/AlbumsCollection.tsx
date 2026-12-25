import { albumCardDetail } from '@raven/core'
import { LIBRARY_PAGE_COPY } from '@raven/wren'
import { useSearchParams } from 'react-router-dom'
import { AlbumGrid } from '@/components/AlbumGrid/AlbumGrid'
import { ListNotice } from '@/components/ListNotice/ListNotice'
import { LIST_SHAPES } from '@/components/ListSkeleton/ListSkeleton'
import { useDateFormat } from '@/lib/dateFormat'
import { COLLECTION_KINDS, collectionPath } from '@/routes'
import { type CollectionBack, CollectionHeader } from '@/screens/Collection/CollectionHeader'
import { CoverSizeButton } from '@/screens/Collection/CoverSizeButton'
import { SortButton } from '@/screens/Collection/SortButton'
import { Page } from '@/shell/Page/Page'
import { useWrenPrefs } from '@/stores/wrenPrefs'
import styles from '@/screens/Collection/Collection.module.scss'
import { useAlbumsPage } from '@raven/wren-data'
import { wrenClient } from '@/lib/wrenClient'

// The way back from a genre's albums.
const GENRES_BACK = {
  to: LIBRARY_PAGE_COPY.genres,
  path: collectionPath(COLLECTION_KINDS.genres),
} as const satisfies CollectionBack

/**
 * Albums: every music library's, found by what is typed and put in Raven's order picked, both in
 * the browser, as a grid of as many covers a row as the cover size picked allows. Each tile shows
 * the date its order goes by, as the account writes dates.
 */
export function AlbumsCollection() {
  const [params] = useSearchParams()
  const { albums, listing, search, count, title, isOneGenre, sort, onSort } = useAlbumsPage({
    session: wrenClient,
    params: Object.fromEntries(params),
  })
  const coverSize = useWrenPrefs((state) => state.coverSize)
  const format = useDateFormat()
  return (
    <Page className={styles.grid}>
      <CollectionHeader
        back={isOneGenre ? GENRES_BACK : undefined}
        count={count}
        search={search.field}
        title={title}
        tools={
          <>
            <SortButton onSort={onSort} sort={sort} />
            <CoverSizeButton />
          </>
        }
      />
      {albums.length === 0 && (
        <ListNotice empty={search.empty} listing={listing} shape={LIST_SHAPES.tiles} />
      )}
      <AlbumGrid
        albums={albums}
        detailOf={(album) => albumCardDetail({ album, sort, format })}
        tileSize={coverSize}
      />
    </Page>
  )
}
