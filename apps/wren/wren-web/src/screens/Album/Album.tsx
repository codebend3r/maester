import {
  type AlbumDetails,
  type AlbumTrack,
  QUEUE_SOURCE_KINDS,
  albumDiscsOf,
  artistNames,
} from '@raven/core'
import { useIsOwner, useServerAlbumFavourite } from '@raven/ui/headless'
import { ALBUM_COPY, PLAYER_COPY, SONG_LEADS, WREN_ICONS, albumMetaOf } from '@raven/wren'
import { useState } from 'react'
import { DetailAction } from '@/components/DetailAction/DetailAction'
import { FavouriteAction } from '@/components/FavouriteAction/FavouriteAction'
import { TracksMenu } from '@/components/TrackMenu/TrackMenu'
import { api } from '@/lib/api'
import { queries } from '@/lib/queries'
import { useCovers } from '@/music/useCovers'
import { AlbumCoverModal } from '@/screens/Album/AlbumCoverModal'
import { ArtistLinks } from '@/screens/Album/ArtistLinks'
import { CollectionHead } from '@/screens/detail/CollectionHead'
import { DetailRoute } from '@/screens/detail/DetailRoute'
import { DetailSplit } from '@/screens/detail/DetailSplit'
import { DetailTrackRow } from '@/screens/detail/DetailTrackRow'
import { DetailTracks } from '@/screens/detail/DetailTracks'
import { QueueAction } from '@/screens/detail/QueueAction'
import { useAuthSession } from '@/stores/authSession'
import { useTracklist } from '@raven/wren-data'
import styles from '@/screens/Album/Album.module.scss'
import { toastFailure } from '@raven/wren-data'

type AlbumPageProps = { details: AlbumDetails }

function AlbumPage({ details }: AlbumPageProps) {
  const { coverOf, largeCoverOf } = useCovers()
  const { album, tracks, discCount, isFavourite } = details
  const [isCoverOpen, setIsCoverOpen] = useState(false)
  const userId = useAuthSession((state) => state.session?.userId ?? null)
  const isOwner = useIsOwner({ queries, userId })
  const favourite = useServerAlbumFavourite({ api, albumId: album.id })
  const { playingId, play, shuffle, playFrom, queue, isMenuOpen, openMenu, closeMenu } =
    useTracklist({
      tracks,
      source: { kind: QUEUE_SOURCE_KINDS.album, id: album.id },
      queued: ALBUM_COPY.queued(album.title),
    })
  const cover = coverOf({ albumId: album.id, coverVersion: album.coverVersion })
  const discs = albumDiscsOf({ tracks, discCount })
  const toggleFavourite = () =>
    favourite.attempt({ variables: !isFavourite, onRefused: toastFailure })
  const renderRow = (item: AlbumTrack) => (
    <DetailTrackRow
      isCurrent={item.id === playingId}
      key={item.key}
      label={item.label}
      lead={{ kind: SONG_LEADS.number, number: item.number }}
      length={item.length}
      onPress={() => playFrom(item.index)}
      track={item.track}
    />
  )
  return (
    <>
      <DetailSplit
        head={
          <CollectionHead
            actions={
              <>
                <FavouriteAction
                  isOn={isFavourite}
                  label={PLAYER_COPY.like}
                  onToggle={toggleFavourite}
                />
                <QueueAction onPress={queue} />
                {isOwner && (
                  <DetailAction
                    icon={WREN_ICONS.image}
                    label={ALBUM_COPY.chooseCover}
                    onPress={() => setIsCoverOpen(true)}
                  />
                )}
              </>
            }
            byline={<ArtistLinks artists={album.artists} />}
            cover={largeCoverOf({ albumId: album.id, coverVersion: album.coverVersion })}
            coverFallback={cover}
            meta={albumMetaOf({ details })}
            onMore={openMenu}
            onPlay={play}
            onShuffle={shuffle}
            title={album.title}
          />
        }
      >
        {discs.map((disc) => (
          <section className={styles.disc} key={disc.key}>
            {disc.title !== null && <h2 className={styles.discTitle}>{disc.title}</h2>}
            <DetailTracks>{disc.tracks.map(renderRow)}</DetailTracks>
          </section>
        ))}
      </DetailSplit>
      {isOwner && (
        <AlbumCoverModal
          albumId={album.id}
          albumTitle={album.title}
          isOpen={isCoverOpen}
          onClose={() => setIsCoverOpen(false)}
        />
      )}
      {isMenuOpen && (
        <TracksMenu
          canAddToPlaylist
          head={{ title: album.title, subtitle: artistNames(album), cover }}
          onClose={closeMenu}
          places={{ artists: album.artists }}
          tracksOf={async () => tracks}
        />
      )}
    </>
  )
}

/**
 * `/album/:id`: the cover, the artists and the facts, Play and Shuffle, Like and Queue, the
 * owner's Choose cover, and the tracks by disc; from `48rem` the head and the tracklist side by side.
 */
export function Album() {
  return (
    <DetailRoute copy={ALBUM_COPY} queryOf={queries.albumQuery}>
      {(details) => <AlbumPage details={details} />}
    </DetailRoute>
  )
}
