import { plural } from '@raven/core'
import { COUNTS_COPY, LIBRARY_PAGE_COPY } from '@raven/wren'
import { useGenresPage } from '@raven/wren-data'
import { ListNotice } from '@/components/ListNotice/ListNotice'
import { LIST_SHAPES } from '@/components/ListSkeleton/ListSkeleton'
import { wrenClient } from '@/lib/wrenClient'
import { genrePath } from '@/routes'
import { CollectionHeader } from '@/screens/Collection/CollectionHeader'
import { Page } from '@/shell/Page/Page'
import { NAVIGATION_ROW_VARIANTS, NavigationRow } from '@/ui/NavigationRow/NavigationRow'
import collectionStyles from '@/screens/Collection/Collection.module.scss'
import styles from '@/screens/Collection/GenresCollection.module.scss'

/**
 * Genres: what every music library's albums are tagged with, by name, each with how many albums
 * it has and opening Albums on them alone.
 */
export function GenresCollection() {
  const { genres, listing, search, count } = useGenresPage(wrenClient)
  return (
    <Page className={collectionStyles.genres}>
      <CollectionHeader count={count} search={search.field} title={LIBRARY_PAGE_COPY.genres} />
      {genres.length === 0 && (
        <ListNotice empty={search.empty} listing={listing} shape={LIST_SHAPES.rows} />
      )}
      {genres.length > 0 && (
        <ul className={styles.rows}>
          {genres.map(({ key, name, albumCount }) => (
            <li className={styles.row} key={key}>
              <NavigationRow
                href={genrePath(name)}
                label={name}
                value={plural({ n: albumCount, ...COUNTS_COPY.albums })}
                variant={NAVIGATION_ROW_VARIANTS.library}
              />
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
