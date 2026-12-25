import { type Letter, plural } from '@raven/core'
import { COUNTS_COPY, LIBRARY_PAGE_COPY, firstAtLetter, matchingArtists } from '@raven/wren'
import { useRef } from 'react'
import { ArtistGrid } from '@/components/ArtistGrid/ArtistGrid'
import { ListNotice } from '@/components/ListNotice/ListNotice'
import { LIST_SHAPES } from '@/components/ListSkeleton/ListSkeleton'
import { CollectionHeader } from '@/screens/Collection/CollectionHeader'
import { IndexRail } from '@/screens/Collection/IndexRail'
import { useListStart } from '@/screens/Collection/useListStart'
import { Page } from '@/shell/Page/Page'
import collectionStyles from '@/screens/Collection/Collection.module.scss'
import styles from '@/screens/Collection/ArtistsCollection.module.scss'
import { useAllArtists, useCollectionSearch } from '@raven/wren-data'
import { wrenClient } from '@/lib/wrenClient'

/**
 * Artists: every music library's, each once, by name, as a grid of cards like Raven's Artists
 * tab, with an A to Z rail to jump the grid to the first card under a letter.
 */
export function ArtistsCollection() {
  const search = useCollectionSearch({
    placeholder: LIBRARY_PAGE_COPY.searchArtists,
    none: LIBRARY_PAGE_COPY.noArtists,
  })
  const grid = useRef<HTMLUListElement>(null)
  const { artists, listing } = useAllArtists({ session: wrenClient, search: '' })
  const shown = matchingArtists({ artists, query: search.query })
  const count = listing.isRead ? plural({ n: shown.length, ...COUNTS_COPY.artists }) : null
  const { listing: listingStart, header } = useListStart({ isShown: shown.length > 0 })
  const jump = (letter: Letter) => {
    const at = firstAtLetter({ names: shown.map(({ sortName }) => sortName), letter })
    if (at === null) return
    grid.current?.children.item(at)?.scrollIntoView({ block: 'start' })
  }
  return (
    <Page className={collectionStyles.artists}>
      <CollectionHeader
        count={count}
        ref={header}
        search={search.field}
        title={LIBRARY_PAGE_COPY.artists}
      />
      {shown.length === 0 && (
        <ListNotice empty={search.empty} listing={listing} shape={LIST_SHAPES.tiles} />
      )}
      {shown.length > 0 && (
        <div className={styles.listing} ref={listingStart}>
          <ArtistGrid artists={shown} className={styles.grid} ref={grid} />
          <IndexRail onLetter={jump} />
        </div>
      )}
    </Page>
  )
}
