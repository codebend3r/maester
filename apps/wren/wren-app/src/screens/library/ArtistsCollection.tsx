import { type Artist, type Letter, plural } from '@raven/core'
import { COUNTS_COPY, firstAtLetter, LIBRARY_PAGE_COPY, matchingArtists } from '@raven/wren'
import { useRef, useState } from 'react'
import { View } from 'react-native'

import { useCovers, useAllArtists, useCollectionSearch } from '@raven/wren-native'
import { CollectionHeader } from '@/screens/library/CollectionHeader'
import type { CollectionPageProps } from '@/screens/library/CollectionPage'
import { LIST_SHAPES } from '@/components/ListSkeleton'
import { IndexRail } from '@/screens/library/IndexRail'
import { ListNotice } from '@/screens/library/ListNotice'
import { usePageInsets } from '@/shell/useShell'
import { type WrenTheme, themedStyles, usePhoneHold } from '@/theme/wrenTheme'
import { PHONE_HOLDS, SIZE, SPACE } from '@/theme/wrenTokens'
import { ARTIST_CARD_HEIGHT, ArtistCard } from '@/ui/ArtistCard'
import { GridList, type GridListHandle } from '@/ui/GridList'
import { useGrid } from '@/ui/TileGrid'

// Every row of cards is the same height, gap included, so the rail jumps by arithmetic.
const ROW_HEIGHT = ARTIST_CARD_HEIGHT + SPACE.s3

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  page: { backgroundColor: colors.bg, flex: 1 },
  header: { paddingBottom: SPACE.s2 },
  row: { height: ROW_HEIGHT },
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
  const list = useRef<GridListHandle<Artist>>(null)
  const [headerEnd, setHeaderEnd] = useState(0)
  const { artists, listing } = useAllArtists({ session, search: '' })
  const { artistPhotoOf } = useCovers(session)
  const grid = useGrid({ tile: SIZE.artistCard })
  const shown = matchingArtists({ artists, query: search.query })
  const count = listing.isRead ? plural({ n: shown.length, ...COUNTS_COPY.artists }) : null
  const jump = (letter: Letter) => {
    const at = firstAtLetter({ names: shown.map(({ sortName }) => sortName), letter })
    if (at === null) return
    const row = Math.floor(at / grid.columns)
    list.current?.scrollToOffset({ offset: headerEnd + row * ROW_HEIGHT, animated: false })
  }
  // Sideways, a phone has too little under the header for the rail, so it runs beside it as well, in the gutter.
  const railTop = usePhoneHold() === PHONE_HOLDS.sideways ? insets.paddingTop : headerEnd
  return (
    <View style={styles.page}>
      <GridList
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
        contentContainerStyle={insets}
        grid={grid}
        items={shown}
        keyOf={(artist) => artist.id}
        keyboardDismissMode="on-drag"
        ref={list}
        renderTile={({ item, width }) => (
          <View style={styles.row}>
            <ArtistCard artist={item} photoOf={artistPhotoOf} width={width} />
          </View>
        )}
        showsVerticalScrollIndicator={false}
      />
      {shown.length > 0 && (
        <IndexRail bottom={insets.paddingBottom} onLetter={jump} top={railTop} />
      )}
    </View>
  )
}
