import { plural } from '@raven/core'
import { COUNTS_COPY, LIBRARY_PAGE_COPY } from '@raven/wren'
import { useGenresPage } from '@raven/wren-native'
import { genreHref } from '@raven/wren-native/headless'
import { useRouter } from 'expo-router'
import { FlatList, View } from 'react-native'

import { CollectionHeader } from '@/screens/library/CollectionHeader'
import type { CollectionPageProps } from '@/screens/library/CollectionPage'
import { LIST_SHAPES } from '@/components/ListSkeleton'
import { ListNotice } from '@/screens/library/ListNotice'
import { usePageInsets } from '@/shell/useShell'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { SIZE, SPACE } from '@/theme/wrenTokens'
import { NAVIGATION_ROW_VARIANTS, NavigationRow } from '@/ui/NavigationRow'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  ground: { backgroundColor: colors.bg, flex: 1 },
  header: { paddingBottom: SPACE.s2 },
  row: { borderBottomColor: colors.line, borderBottomWidth: SIZE.hairline },
}))

/**
 * Genres: what every music library's albums are tagged with, by name, each with how many albums
 * it has and opening Albums on them alone.
 */
export function GenresCollection({ session, onBack }: CollectionPageProps) {
  const styles = useStyles()
  const router = useRouter()
  const insets = usePageInsets()
  const { genres, listing, search, count } = useGenresPage(session)
  return (
    <FlatList
      ListEmptyComponent={
        <ListNotice empty={search.empty} listing={listing} shape={LIST_SHAPES.rows} />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          <CollectionHeader
            count={count}
            onBack={onBack}
            search={search.field}
            title={LIBRARY_PAGE_COPY.genres}
          />
        </View>
      }
      contentContainerStyle={insets}
      data={genres}
      keyExtractor={({ key }) => key}
      keyboardDismissMode="on-drag"
      renderItem={({ item }) => (
        <View style={styles.row}>
          <NavigationRow
            label={item.name}
            onPress={() => router.push(genreHref(item.name))}
            value={plural({ n: item.albumCount, ...COUNTS_COPY.albums })}
            variant={NAVIGATION_ROW_VARIANTS.library}
          />
        </View>
      )}
      style={styles.ground}
    />
  )
}
