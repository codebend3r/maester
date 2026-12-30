import { albumCardDetail } from '@raven/core'
import { COVER_SIZES, type CoverSize, LIBRARY_PAGE_COPY } from '@raven/wren'
import { useLocalSearchParams } from 'expo-router'

import { useAlbumsPage, useCovers, useDateFormat } from '@raven/wren-native'
import { AlbumTileOf } from '@/ui/AlbumTile'
import { CollectionHeader } from '@/screens/library/CollectionHeader'
import type { CollectionPageProps } from '@/screens/library/CollectionPage'
import { GridList } from '@/ui/GridList'
import { useGrid } from '@/ui/TileGrid'
import { LIST_SHAPES } from '@/components/ListSkeleton'
import { ListNotice } from '@/screens/library/ListNotice'
import { CoverSizeButton } from '@/screens/library/CoverSizeButton'
import { SortButton } from '@/screens/library/SortButton'
import { usePageInsets } from '@/shell/useShell'
import { useWrenPrefs } from '@/stores/wrenPrefs'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { SIZE, SPACE } from '@/theme/wrenTokens'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  ground: { backgroundColor: colors.bg, flex: 1 },
  content: { gap: SPACE.s5 },
}))

// Each cover size's tile width: Albums fits as many columns of it as the width holds.
const COVER_WIDTHS = {
  [COVER_SIZES.extraSmall]: SIZE.coverExtraSmall,
  [COVER_SIZES.small]: SIZE.coverSmall,
  [COVER_SIZES.medium]: SIZE.coverMedium,
  [COVER_SIZES.large]: SIZE.coverLarge,
  [COVER_SIZES.extraLarge]: SIZE.coverExtraLarge,
} as const satisfies Record<CoverSize, number>

/**
 * Albums: every music library's, found by what is typed and put in the order picked, both on
 * the device, as a grid of as many columns as fit at the cover size kept in the prefs. Each tile
 * shows the date its order goes by, as the account writes dates.
 */
export function AlbumsCollection({ session, onBack }: CollectionPageProps) {
  const styles = useStyles()
  const insets = usePageInsets()
  const { coverOf } = useCovers(session)
  const { albums, listing, search, count, title, isOneGenre, sort, onSort } = useAlbumsPage({
    session,
    params: useLocalSearchParams(),
  })
  const coverSize = useWrenPrefs((state) => state.coverSize)
  const format = useDateFormat()
  const grid = useGrid({ tile: COVER_WIDTHS[coverSize] })
  return (
    <GridList
      ListEmptyComponent={
        <ListNotice empty={search.empty} listing={listing} shape={LIST_SHAPES.tiles} />
      }
      ListHeaderComponent={
        <CollectionHeader
          backTo={isOneGenre ? LIBRARY_PAGE_COPY.genres : undefined}
          count={count}
          onBack={onBack}
          search={search.field}
          title={title}
          tools={
            <>
              <SortButton onSort={onSort} sort={sort} />
              <CoverSizeButton />
            </>
          }
        />
      }
      contentContainerStyle={[insets, styles.content]}
      grid={grid}
      items={albums}
      keyOf={(album) => album.id}
      keyboardDismissMode="on-drag"
      renderTile={({ item, width }) => (
        <AlbumTileOf
          album={item}
          coverOf={coverOf}
          detail={albumCardDetail({ album: item, sort, format })}
          width={width}
        />
      )}
      style={styles.ground}
    />
  )
}
