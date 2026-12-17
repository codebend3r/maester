import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type AlbumDetails,
  DOWNLOAD_TARGET_KINDS,
  MATCH_STATES,
  QUEUE_SOURCE_KINDS,
  RADIO_SEED_KINDS,
  routeState,
} from '@raven/core'
import { BUTTON_TONES, Button, classNames } from '@raven/ui'
import { afterAlbumMatch, useAudioQueue } from '@raven/ui/headless'
import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { AddToPlaylistDialog } from '@/components/AddToPlaylistDialog/AddToPlaylistDialog'
import { AdminOnly } from '@/components/AdminOnly/AdminOnly'
import { AlbumCover } from '@/components/AlbumCover/AlbumCover'
import { AlbumCoverDialog } from '@/components/AlbumCoverDialog/AlbumCoverDialog'
import { ALBUM_COVER_DIALOG_COPY } from '@/components/AlbumCoverDialog/copy'
import { AlbumMatchDialog } from '@/components/AlbumMatchDialog/AlbumMatchDialog'
import { BackButton } from '@/components/BackButton/BackButton'
import { useAlbumMenu } from '@/components/MusicMenu/useMusicMenu'
import { DownloadButton } from '@/components/DownloadButton/DownloadButton'
import { FavouriteButton } from '@/components/FavouriteButton/FavouriteButton'
import { RouteView } from '@/components/RouteState/RouteState'
import { Bone } from '@/components/Skeleton/Skeleton'
import { START_RADIO_LOOKS, StartRadio } from '@/components/StartRadio/StartRadio'
import { TrackList, type TrailProps } from '@/components/TrackList/TrackList'
import { albumFacts } from '@/lib/music'
import { useMusicLinks } from '@/lib/useMusicLinks'
import { POSTER_SIZES } from '@/lib/posters'
import { albumQuery, libraryQuery } from '@/lib/queries'
import { useRouteId } from '@/lib/routeQuery'
import { useAlbumFavourite } from '@/lib/useMusicFavourite'
import { ALBUM_COPY } from '@/pages/AlbumPage/copy'
import styles from '@/pages/AlbumPage/AlbumPage.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { handled } from '@/lib/handled'

type AlbumTrackControlsProps = TrailProps

// A track row's own controls: Start radio from it, and Add to playlist, which asks which one.
const AlbumTrackControls = ({ track }: AlbumTrackControlsProps) => {
  const [isAdding, setAdding] = useState(false)
  return (
    <>
      <StartRadio
        seed={{ kind: RADIO_SEED_KINDS.track, id: track.id }}
        title={track.title}
        look={START_RADIO_LOOKS.icon}
      />
      <Button
        tone={BUTTON_TONES.ghost}
        icon="list"
        aria-label={ALBUM_COPY.addTrackToPlaylist(track.title)}
        onClick={() => setAdding(true)}
      />
      {isAdding && <AddToPlaylistDialog tracks={[track]} onClose={() => setAdding(false)} />}
    </>
  )
}

type AlbumViewProps = { details: AlbumDetails }

/**
 * The page once its album is known: cover, title, artists and facts, then the
 * actions by what they do (play it now, queue it, keep it, and a manager's
 * Fix match and Choose cover at the end), then the tracks by disc.
 */
const AlbumView = ({ details }: AlbumViewProps) => {
  const titleId = useId()
  const queryClient = useQueryClient()
  const { album } = details
  const library = useQuery(libraryQuery(album.libraryId))
  const links = useMusicLinks()
  const playTracks = useAudioQueue((store) => store.playTracks)
  const playNext = useAudioQueue((store) => store.playNext)
  const addToQueue = useAudioQueue((store) => store.addToQueue)
  const [isFixing, setFixing] = useState(false)
  const [isChoosingCover, setChoosingCover] = useState(false)
  const [isAdding, setAdding] = useState(false)
  const favourite = useAlbumFavourite({ albumId: album.id })
  const { coverProps, coverClass, menu } = useAlbumMenu({ album, isOnAlbum: true })
  const { tracks } = details
  const source = { kind: QUEUE_SOURCE_KINDS.album, id: album.id }
  const isOneArtist =
    album.artists.length === 1 &&
    tracks.every(
      (track) =>
        track.artists.length === 1 &&
        (track.artists[0]?.id ?? null) === (album.artists[0]?.id ?? null),
    )
  const play = (startAt: number) => playTracks({ tracks, startAt, source })
  const discs = [...new Set(tracks.map((track) => track.disc))].toSorted((a, b) => a - b)

  return (
    <article className={styles.page} aria-labelledby={titleId}>
      <BackButton
        fallback={links.library({
          libraryId: album.libraryId,
          name: library.data?.name ?? COMMON_COPY.library,
        })}
        className={styles.back}
      />
      <header className={styles.header}>
        {/* A finger's long press alone: the facts and links it opens are beside the cover too. */}
        {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions */}
        <div className={classNames([styles.cover, coverClass])} {...coverProps}>
          <AlbumCover album={album} sizes={POSTER_SIZES.album} isLarge />
        </div>
        {menu}
        <div className={styles.heading}>
          <p className={styles.eyebrow}>{ALBUM_COPY.eyebrow}</p>
          <h1 id={titleId} className={styles.title}>
            {album.title}
          </h1>
          <p className={styles.artists}>
            {album.artists.map((artist, index) => (
              <span key={artist.id}>
                {index > 0 && COMMON_COPY.listSeparator}
                <Link to={links.artist(artist.id)}>{artist.name}</Link>
              </span>
            ))}
          </p>
          <p className={styles.facts}>{albumFacts({ album }).join(COMMON_COPY.separator)}</p>
          {details.label !== null && <p className={styles.label}>{details.label}</p>}
          <div className={styles.actions}>
            <div className={`${styles.group} ${styles.play}`}>
              <Button
                tone={BUTTON_TONES.primary}
                icon="play"
                disabled={tracks.length === 0}
                onClick={() => play(0)}
              >
                {COMMON_COPY.play}
              </Button>
              <Button
                icon="shuffle"
                disabled={tracks.length === 0}
                onClick={() => playTracks({ tracks, source, isShuffled: true })}
              >
                {COMMON_COPY.shuffle}
              </Button>
              <StartRadio
                seed={{ kind: RADIO_SEED_KINDS.album, id: album.id }}
                title={album.title}
              />
            </div>
            <div className={`${styles.group} ${styles.queue}`}>
              <Button
                icon="skipNext"
                disabled={tracks.length === 0}
                onClick={() => playNext(tracks)}
              >
                {ALBUM_COPY.playNext}
              </Button>
              <Button icon="plus" disabled={tracks.length === 0} onClick={() => addToQueue(tracks)}>
                {ALBUM_COPY.addToQueue}
              </Button>
            </div>
            <div className={`${styles.group} ${styles.keep}`}>
              <FavouriteButton isFavourite={details.isFavourite} onToggle={favourite.mutate} />
              <Button icon="list" disabled={tracks.length === 0} onClick={() => setAdding(true)}>
                {COMMON_COPY.addToPlaylist}
              </Button>
              {tracks.length > 0 && (
                <DownloadButton target={{ kind: DOWNLOAD_TARGET_KINDS.album, albumId: album.id }} />
              )}
            </div>
            <AdminOnly>
              <div className={`${styles.group} ${styles.manage}`}>
                <Button tone={BUTTON_TONES.ghost} icon="wand" onClick={() => setFixing(true)}>
                  {album.match === MATCH_STATES.unmatched ? ALBUM_COPY.match : COMMON_COPY.fixMatch}
                </Button>
                <Button
                  tone={BUTTON_TONES.ghost}
                  icon="image"
                  onClick={() => setChoosingCover(true)}
                >
                  {ALBUM_COVER_DIALOG_COPY.choose}
                </Button>
              </div>
            </AdminOnly>
          </div>
        </div>
      </header>

      {discs.map((disc) => (
        <section key={disc} className={styles.disc} aria-label={ALBUM_COPY.disc(disc)}>
          {discs.length > 1 && <h2 className={styles.discTitle}>{ALBUM_COPY.disc(disc)}</h2>}
          <TrackList
            tracks={tracks.filter((track) => track.disc === disc)}
            onPlay={(index) => play(tracks.findIndex((track) => track.disc === disc) + index)}
            shouldShowArtists={!isOneArtist}
            Trail={AlbumTrackControls}
            label={discs.length > 1 ? ALBUM_COPY.discTracks(disc) : ALBUM_COPY.tracks}
          />
        </section>
      ))}

      {isAdding && <AddToPlaylistDialog tracks={tracks} onClose={() => setAdding(false)} />}

      {isChoosingCover && (
        <AlbumCoverDialog album={album} onClose={() => setChoosingCover(false)} />
      )}

      {isFixing && (
        <AlbumMatchDialog
          album={album}
          onClose={() => setFixing(false)}
          onMatched={() => {
            setFixing(false)
            handled(afterAlbumMatch({ queryClient, libraryId: album.libraryId }))
          }}
        />
      )}
    </article>
  )
}

// The page before its album is known: the cover's square, a title and a few rows.
const AlbumSkeleton = () => (
  <>
    <Bone shape="button" />
    <Bone shape="hero" width="half" />
    <Bone shape="text" width="short" />
    <Bone shape="text" width="most" />
    <Bone shape="text" width="most" />
  </>
)

// `/albums/:id`: an album's cover, artists, facts and tracks, which play into the queue.
export const AlbumPage = () => {
  const id = useRouteId()
  const page = routeState({ id, query: useQuery(albumQuery(id)) })
  return (
    <RouteView page={page} noun={ALBUM_COPY.noun} shape={<AlbumSkeleton />}>
      {(details) => <AlbumView details={details} />}
    </RouteView>
  )
}
