import {
  type AlbumSummary,
  type ArtistDetails,
  QUEUE_SOURCE_KINDS,
  albumCardDetail,
} from '@raven/core'
import { useServerArtistFavourite } from '@raven/ui/headless'
import {
  ARTIST_COPY,
  FIRST_ARTIST_ORDER,
  type ListOrder,
  PLAYER_COPY,
  artistAlbumsOf,
  artistMetaOf,
  listOrderOf,
} from '@raven/wren'
import { useState } from 'react'
import { ScrollView, TVFocusGuideView } from 'react-native'

import { AlbumTileOf } from '@/components/AlbumTileOf'
import {
  useAlbumTracks,
  useCovers,
  useDateFormat,
  toastFailure,
  type WrenSession,
} from '@raven/wren-native'
import { DetailHead } from '@/screens/detail/DetailHead'
import { DetailRoute } from '@/screens/detail/DetailRoute'
import { DETAIL_LIST_CONTENT, DetailSplit } from '@/screens/detail/DetailSplit'
import { SortButton } from '@/screens/library/SortButton'
import { TileSection } from '@/screens/library/TileSection'
import { FavouriteButton } from '@/ui/FavouriteButton'
import { SPACE } from '@/theme/tvTokens'
import { themedStyles } from '@/theme/wrenTheme'

const useStyles = themedStyles(() => ({
  albums: { ...DETAIL_LIST_CONTENT, gap: SPACE.s6 },
  tools: { alignItems: 'flex-start' },
}))

type ArtistPageProps = { session: WrenSession; details: ArtistDetails }

function ArtistPage({ session, details }: ArtistPageProps) {
  const styles = useStyles()
  const albumTracks = useAlbumTracks(session)
  const { coverOf, artistPhotoOf } = useCovers(session)
  const { artist, albums, appearsOn, isFavourite } = details
  // Kept while the page is open, so every artist opens latest released first.
  const [order, setOrder] = useState<ListOrder>(FIRST_ARTIST_ORDER)
  const shown = artistAlbumsOf({ details, order })
  const format = useDateFormat()
  const tileOf = (album: AlbumSummary) => (
    <AlbumTileOf
      album={album}
      coverOf={coverOf}
      detail={albumCardDetail({ album, sort: order.sort, format })}
    />
  )
  const favourite = useServerArtistFavourite({ api: session.api, artistId: artist.id })
  // The artist's songs are their albums' tracks, read only once something plays them.
  const tracksOf = () => albumTracks(albums.map(({ id }) => id))
  const meta = artistMetaOf({ artist })
  const follow = () => favourite.attempt({ variables: !isFavourite, onRefused: toastFailure })
  return (
    <DetailSplit
      head={
        <DetailHead
          actions={
            <FavouriteButton isOn={isFavourite} label={PLAYER_COPY.follow} onToggle={follow} />
          }
          cover={artistPhotoOf(artist)}
          isRound
          menu={{ canAddToPlaylist: false, line: meta, places: {} }}
          meta={meta}
          session={session}
          source={{ kind: QUEUE_SOURCE_KINDS.artist, id: artist.id }}
          title={artist.name}
          tracksOf={tracksOf}
        />
      }
      list={
        <ScrollView contentContainerStyle={styles.albums}>
          {albums.length + appearsOn.length > 0 && (
            // As wide as the list, so Up from any tile of the first row lands on Sort.
            <TVFocusGuideView autoFocus style={styles.tools}>
              <SortButton onSort={(sort) => setOrder(listOrderOf(sort))} sort={order.sort} />
            </TVFocusGuideView>
          )}
          <TileSection
            items={shown.albums}
            keyOf={(album) => album.id}
            renderTile={tileOf}
            title={ARTIST_COPY.albums}
          />
          <TileSection
            items={shown.appearsOn}
            keyOf={(album) => album.id}
            renderTile={tileOf}
            title={ARTIST_COPY.appearsOn}
          />
        </ScrollView>
      }
    />
  )
}

/**
 * `/artist/[id]`: the artist's photo or initial, their name and counts, Play, Shuffle, Follow and
 * More, then Sort over their albums and the albums of others they appear on, both in the order
 * it picks, the latest released first until one is picked.
 */
export function Artist() {
  return (
    <DetailRoute Page={ArtistPage} copy={ARTIST_COPY} queryOf={(queries) => queries.artistQuery} />
  )
}
