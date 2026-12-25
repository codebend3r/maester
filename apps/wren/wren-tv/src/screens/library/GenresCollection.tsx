import { plural } from '@raven/core'
import { COUNTS_COPY, LIBRARY_PAGE_COPY } from '@raven/wren'
import { useGenresPage } from '@raven/wren-native'
import { genreHref } from '@raven/wren-native/headless'
import { router } from 'expo-router'
import { FlatList } from 'react-native'

import { ListNotice } from '@/components/ListNotice'
import { CollectionHeader } from '@/screens/library/CollectionHeader'
import type { CollectionPageProps } from '@/screens/library/CollectionPage'
import { SPACE } from '@/theme/tvTokens'
import { themedStyles } from '@/theme/wrenTheme'
import { ListFrame } from '@/ui/ListFrame'
import { ListRow } from '@/ui/ListRow'

const useStyles = themedStyles(({ colors }) => ({
  ground: { backgroundColor: colors.bg, flex: 1 },
  // It grows to the list's height, so the stand-in for no rows, the loading mark, sits centred.
  content: { flexGrow: 1, padding: SPACE.gutter },
}))

/**
 * Genres: what every music library's albums are tagged with, by name, each with how many albums
 * it has and opening Albums on them alone.
 */
export function GenresCollection({ session }: CollectionPageProps) {
  const styles = useStyles()
  const { genres, listing, search, count } = useGenresPage(session)
  return (
    <ListFrame style={styles.ground}>
      {(fill) => (
        <FlatList
          ListEmptyComponent={<ListNotice empty={search.empty} listing={listing} />}
          ListHeaderComponent={
            <CollectionHeader
              count={count}
              search={search.field}
              title={LIBRARY_PAGE_COPY.genres}
            />
          }
          contentContainerStyle={styles.content}
          data={genres}
          keyExtractor={({ key }) => key}
          renderItem={({ item }) => (
            <ListRow
              canOpen
              onPress={() => router.push(genreHref(item.name))}
              title={item.name}
              value={plural({ n: item.albumCount, ...COUNTS_COPY.albums })}
            />
          )}
          style={fill}
        />
      )}
    </ListFrame>
  )
}
