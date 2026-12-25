import { type Artist, type Letter, plural } from '@raven/core'
import { COUNTS_COPY, firstAtLetter, LIBRARY_PAGE_COPY, matchingArtists } from '@raven/wren'
import { useRef, useState } from 'react'
import { FlatList, View } from 'react-native'

import { useCovers, useAllArtists, useCollectionSearch } from '@raven/wren-native'
import { CollectionHeader } from '@/screens/library/CollectionHeader'
import type { CollectionPageProps } from '@/screens/library/CollectionPage'
import { LIST_SHAPES } from '@/components/ListSkeleton'
import { IndexRail } from '@/screens/library/IndexRail'
import { ListNotice } from '@/screens/library/ListNotice'
import { usePageInsets } from '@/shell/useShell'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { SIZE, SPACE } from '@/theme/wrenTokens'
import { ARTIST_CARD_HEIGHT, ArtistCard } from '@/ui/ArtistCard'
import { GRID_GAP, GRID_WINDOW, useGrid } from '@/ui/TileGrid'

// Every row of cards is the same height, gap included, so the rail jumps by arithmetic.
const ROW_HEIGHT = ARTIST_CARD_HEIGHT + SPACE.s3

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  page: { backgroundColor: colors.bg, flex: 1 },
  header: { paddingBottom: SPACE.s2 },
  row: { height: ROW_HEIGHT },
  columns: { gap: GRID_GAP },
}))

/**
 * Artists: every music library's, each once, by name, as a grid of cards like raven's Artists
 * tab, with an A to Z rail to jump the grid to the row of the first card under a letter, a press
 * or a slide along it at a time.
 */
export function ArtistsCollection({ session, onBack }: CollectionPageProps) {
  const styles = useStyles()
  const insets = usePageInsets()
  const search = useCollectionSearch({
    placeholder: LIBRARY_PAGE_COPY.searchArtists,
    none: LIBRARY_PAGE_COPY.noArtists,
  })
  const list = useRef<FlatList<Artist>>(null)
  const [headerEnd, setHeaderEnd] = useState(0)
  const { artists, listing } = useAllArtists({ session, search: '' })
  const { artistPhotoOf } = useCovers(session)
  const { columns, tileWidth, onLayout } = useGrid({ tile: SIZE.artistCard })
  const shown = matchingArtists({ artists, query: search.query })
  const count = listing.isRead ? plural({ n: shown.length, ...COUNTS_COPY.artists }) : null
  const jump = (letter: Letter) => {
    const at = firstAtLetter({ names: shown.map(({ sortName }) => sortName), letter })
    if (at === null) return
    const row = Math.floor(at / columns)
    list.current?.scrollToOffset({ offset: headerEnd + row * ROW_HEIGHT, animated: false })
  }
  return (
    <View style={styles.page}>
      <FlatList
        ListEmptyComponent={
          <ListNotice empty={search.empty} listing={listing} shape={LIST_SHAPES.tiles} />
        }
        ListHeaderComponent={
          <View
            onLayout={({ nativeEvent: { layout } }) => setHeaderEnd(layout.y + layout.height)}
            style={styles.header}
          >
            <CollectionHeader
              count={count}
              onBack={onBack}
              search={search.field}
              title={LIBRARY_PAGE_COPY.artists}
            />
          </View>
        }
        // React Native refuses a row's style on a list of one column.
        columnWrapperStyle={columns > 1 && styles.columns}
        contentContainerStyle={insets}
        data={shown}
        key={columns}
        keyExtractor={(artist) => String(artist.id)}
        keyboardDismissMode="on-drag"
        numColumns={columns}
        onLayout={onLayout}
        ref={list}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <ArtistCard artist={item} photoOf={artistPhotoOf} width={tileWidth} />
          </View>
        )}
        showsVerticalScrollIndicator={false}
        windowSize={GRID_WINDOW}
      />
      {shown.length > 0 && (
        <IndexRail bottom={insets.paddingBottom} onLetter={jump} top={headerEnd} />
      )}
    </View>
  )
}
