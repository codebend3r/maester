import type { AlbumSummary } from '@raven/core'
import type { CoverSize } from '@raven/wren'
import { useCovers } from '@/music/useCovers'
import { AlbumTileOf } from '@/ui/AlbumTile/AlbumTile'
import { type GridColumns, TileGrid } from '@/ui/TileGrid/TileGrid'

type AlbumGridProps = {
  albums: readonly AlbumSummary[]
  // How many a row holds on each layout, where it is not a grid's usual two and five.
  columns?: GridColumns
  // As many tiles a row as this size allows, in place of `columns`: Albums' cover size.
  tileSize?: CoverSize
  // A third line under each album, where the place adds one: the date its list is ordered by.
  detailOf?: (album: AlbumSummary) => string | null
  // What else a press does on the way to the album's page: Search remembers it.
  onOpen?: (album: AlbumSummary) => void
}

// Albums as a grid of tiles, each with its cover, opening its page.
export function AlbumGrid({ albums, columns, tileSize, detailOf, onOpen }: AlbumGridProps) {
  const { coverOf } = useCovers()
  return (
    <TileGrid
      columns={columns}
      items={albums}
      tileSize={tileSize}
      keyOf={(album) => album.id}
      renderTile={({ item }) => (
        <AlbumTileOf
          album={item}
          coverOf={coverOf}
          detail={detailOf?.(item) ?? null}
          onPress={onOpen}
        />
      )}
    />
  )
}
