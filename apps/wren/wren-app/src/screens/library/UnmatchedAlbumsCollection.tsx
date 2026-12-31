import { plural } from '@raven/core'
import { COUNTS_COPY, LIBRARY_PAGE_COPY } from '@raven/wren'

import { useCovers, useUnmatchedAlbums } from '@raven/wren-native'
import { CollectionHeader } from '@/screens/library/CollectionHeader'
import type { CollectionPageProps } from '@/screens/library/CollectionPage'
import { LIST_SHAPES } from '@/components/ListSkeleton'
import { ListNotice } from '@/screens/library/ListNotice'
import { usePageInsets } from '@/shell/useShell'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { SPACE } from '@/theme/wrenTokens'
import { AlbumTileOf } from '@/ui/AlbumTile'
import { GridList } from '@/ui/GridList'
import { useGrid } from '@/ui/TileGrid'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  ground: { backgroundColor: colors.bg, flex: 1 },
  content: { gap: SPACE.s5 },
}))

/**
 * Unmatched albums: every music library's albums no MusicBrainz release was found for, by
 * title, as raven's tab of the name lists them, in a grid of covers.
 */
export function UnmatchedAlbumsCollection({ session, onBack }: CollectionPageProps) {
  const styles = useStyles()
  const insets = usePageInsets()
  const grid = useGrid()
  const { coverOf } = useCovers(session)
  const { albums, listing } = useUnmatchedAlbums(session)
  const isCounted = listing.isRead && albums.length > 0
  return (
    <GridList
      ListEmptyComponent={
        <ListNotice
          empty={LIBRARY_PAGE_COPY.noUnmatchedAlbums}
          listing={listing}
          shape={LIST_SHAPES.tiles}
        />
      }
      ListHeaderComponent={
        <CollectionHeader
          count={isCounted ? plural({ n: albums.length, ...COUNTS_COPY.albums }) : null}
          onBack={onBack}
          title={LIBRARY_PAGE_COPY.unmatchedAlbums}
        />
      }
      contentContainerStyle={[insets, styles.content]}
      grid={grid}
      items={albums}
      keyOf={(album) => album.id}
      renderTile={({ item, width }) => <AlbumTileOf album={item} coverOf={coverOf} width={width} />}
      style={styles.ground}
    />
  )
}
