import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ARTIST_ALBUM_SORT,
  QUEUE_SOURCE_KINDS,
  RADIO_SEED_KINDS,
  type AlbumSummary,
  type ArtistDetails,
  routeState,
  sortedAlbums,
  albumOrderingOf,
  reversedDirection,
} from '@raven/core'
import { Button } from '@raven/ui'
import { useId, useState } from 'react'
import { useAudioQueue } from '@raven/ui/headless'
import { AlbumGrid, AlbumGridSkeleton } from '@/components/AlbumGrid/AlbumGrid'
import { BackButton } from '@/components/BackButton/BackButton'
import { FavouriteButton } from '@/components/FavouriteButton/FavouriteButton'
import { MusicSortPicker } from '@/components/MusicSortPicker/MusicSortPicker'
import { RouteView } from '@/components/RouteState/RouteState'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { Bone } from '@/components/Skeleton/Skeleton'
import { START_RADIO_LOOKS, StartRadio } from '@/components/StartRadio/StartRadio'
import { useMusicLinks } from '@/lib/useMusicLinks'
import { albumQuery, artistQuery } from '@/lib/queries'
import { useRouteId } from '@/lib/routeQuery'
import { useArtistFavourite } from '@/lib/useMusicFavourite'
import { ARTIST_COPY } from '@/pages/ArtistPage/copy'
import styles from '@/pages/ArtistPage/ArtistPage.module.scss'
import { COMMON_COPY, MUSIC_COPY } from '@/lib/copy'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

type ArtistViewProps = { details: ArtistDetails }

type PlayAlbumsProps = { albums: readonly AlbumSummary[]; isShuffled: boolean }

// Albums with a track to play between them.
const hasTracks = (albums: readonly AlbumSummary[]): boolean =>
  albums.some((album) => album.trackCount > 0)

/**
 * The page once its artist is known: the name and counts, their albums, and the albums of others
 * they appear on, both in the one order picked here, which opens latest released first and is
 * not kept between visits.
 */
const ArtistView = ({ details }: ArtistViewProps) => {
  const titleId = useId()
  const albumsId = useId()
  const appearsId = useId()
  const { artist } = details
  const [ordering, setOrdering] = useState(() => albumOrderingOf(ARTIST_ALBUM_SORT))
  const albums = sortedAlbums({ albums: details.albums, ...ordering })
  const appearsOn = sortedAlbums({ albums: details.appearsOn, ...ordering })
  const favourite = useArtistFavourite({ artistId: artist.id })
  const links = useMusicLinks()
  const queryClient = useQueryClient()
  const playTracks = useAudioQueue((store) => store.playTracks)
  const source = { kind: QUEUE_SOURCE_KINDS.artist, id: artist.id }
  // The albums' tracks are read only when one of the buttons asks for them, in the order shown.
  const play = useMutation({
    mutationFn: async ({ albums: chosen, isShuffled }: PlayAlbumsProps) => {
      const read = await Promise.all(chosen.map(({ id }) => queryClient.fetchQuery(albumQuery(id))))
      const tracks = read.flatMap((album) => album.tracks)
      playTracks(isShuffled ? { tracks, source, isShuffled } : { tracks, source })
    },
  })
  const all = [...albums, ...appearsOn]
  return (
    <article className={styles.page} aria-labelledby={titleId}>
      <BackButton fallback={links.home} className={styles.back} />
      <header className={styles.header}>
        <p className={styles.eyebrow}>{ARTIST_COPY.eyebrow}</p>
        <div className={styles.titleRow}>
          <h1 id={titleId} className={styles.title}>
            {artist.name}
          </h1>
          <FavouriteButton isFavourite={details.isFavourite} onToggle={favourite.mutate} />
          <StartRadio
            seed={{ kind: RADIO_SEED_KINDS.artist, id: artist.id }}
            title={artist.name}
            look={START_RADIO_LOOKS.icon}
          />
        </div>
        <p className={styles.count}>{MUSIC_COPY.artistCounts(artist)}</p>
        <div className={styles.actions}>
          <Button
            icon="play"
            disabled={play.isPending || !hasTracks(albums)}
            onClick={() => play.mutate({ albums, isShuffled: false })}
          >
            {ARTIST_COPY.playAlbums}
          </Button>
          <Button
            icon="shuffle"
            disabled={play.isPending || !hasTracks(albums)}
            onClick={() => play.mutate({ albums, isShuffled: true })}
          >
            {ARTIST_COPY.shuffleAlbums}
          </Button>
          <Button
            icon="shuffle"
            disabled={play.isPending || !hasTracks(appearsOn)}
            onClick={() => play.mutate({ albums: appearsOn, isShuffled: true })}
          >
            {ARTIST_COPY.shuffleAppearsOn}
          </Button>
          <Button
            icon="shuffle"
            disabled={play.isPending || !hasTracks(all)}
            onClick={() => play.mutate({ albums: all, isShuffled: true })}
          >
            {ARTIST_COPY.shuffleAll}
          </Button>
        </div>
        {play.isError && <Alert tone={ALERT_TONES.error}>{play.error.message}</Alert>}
      </header>
      {all.length > 0 && (
        <div className={styles.sorting}>
          <MusicSortPicker
            sort={ordering.sort}
            order={ordering.order}
            onSort={(sort) => setOrdering(albumOrderingOf(sort))}
            onReverse={() =>
              setOrdering((current) => ({ ...current, order: reversedDirection(current.order) }))
            }
          />
        </div>
      )}
      {albums.length > 0 && (
        <section className={styles.section} aria-labelledby={albumsId}>
          <SectionHeading id={albumsId}>{COMMON_COPY.albums}</SectionHeading>
          <AlbumGrid albums={albums} sort={ordering.sort} />
        </section>
      )}
      {appearsOn.length > 0 && (
        <section className={styles.section} aria-labelledby={appearsId}>
          <SectionHeading id={appearsId}>{ARTIST_COPY.appearsOn}</SectionHeading>
          <AlbumGrid albums={appearsOn} sort={ordering.sort} />
        </section>
      )}
      {albums.length === 0 && appearsOn.length === 0 && (
        <p className={styles.empty}>{ARTIST_COPY.empty(artist.name)}</p>
      )}
    </article>
  )
}

const ArtistSkeleton = () => (
  <>
    <Bone shape="button" />
    <Bone shape="title" width="half" />
    <Bone shape="text" width="short" />
    <AlbumGridSkeleton />
  </>
)

// `/artists/:id`: an artist's albums, and the albums of others they appear on.
export const ArtistPage = () => {
  const id = useRouteId()
  const page = routeState({ id, query: useQuery(artistQuery(id)) })
  return (
    <RouteView page={page} noun={ARTIST_COPY.noun} shape={<ArtistSkeleton />}>
      {(details) => <ArtistView details={details} />}
    </RouteView>
  )
}
