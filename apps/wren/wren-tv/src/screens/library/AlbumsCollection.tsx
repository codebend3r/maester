import { albumCardDetail } from '@raven/core'
import { COVER_SIZES, type CoverSize } from '@raven/wren'
import { useLocalSearchParams } from 'expo-router'

import { ListNotice } from '@/components/ListNotice'
import { useAlbumsPage, useCovers, useDateFormat } from '@raven/wren-native'
import { AlbumTileOf } from '@/components/AlbumTileOf'
import { CollectionGrid } from '@/screens/library/CollectionGrid'
import { CollectionHeader } from '@/screens/library/CollectionHeader'
import type { CollectionPageProps } from '@/screens/library/CollectionPage'
import { CoverSizeButton } from '@/screens/library/CoverSizeButton'
import { SortButton } from '@/screens/library/SortButton'
import { useWrenPrefs } from '@/stores/wrenPrefs'
import { SIZE } from '@/theme/tvTokens'

// Each cover size's tile width on a 1920 point TV: Albums fits as many columns as it holds.
const COVER_WIDTHS = {
  [COVER_SIZES.extraSmall]: SIZE.coverExtraSmall,
  [COVER_SIZES.small]: SIZE.coverSmall,
  [COVER_SIZES.medium]: SIZE.tile,
  [COVER_SIZES.large]: SIZE.tileLarge,
  [COVER_SIZES.extraLarge]: SIZE.coverExtraLarge,
} as const satisfies Record<CoverSize, number>

/**
 * Albums: every music library's, found by what is typed and put in the order picked, both on the
 * TV, as a grid of as many columns as fit at the cover size kept in the prefs. Each tile shows the
 * date its order goes by, as the account writes dates.
 */
export function AlbumsCollection({ session }: CollectionPageProps) {
  const { coverOf } = useCovers(session)
  const { albums, listing, search, count, title, sort, onSort } = useAlbumsPage({
    session,
    params: useLocalSearchParams(),
  })
  const tile = COVER_WIDTHS[useWrenPrefs((state) => state.coverSize)]
  const format = useDateFormat()
  return (
    <CollectionGrid
      empty={<ListNotice empty={search.empty} listing={listing} />}
      header={
        <CollectionHeader count={count} search={search.field} title={title}>
          <SortButton onSort={onSort} sort={sort} />
          <CoverSizeButton />
        </CollectionHeader>
      }
      items={albums}
      keyOf={(album) => album.id}
      renderTile={(album) => (
        <AlbumTileOf
          album={album}
          coverOf={coverOf}
          detail={albumCardDetail({ album, sort, format })}
          width={tile}
        />
      )}
      tile={tile}
    />
  )
}
