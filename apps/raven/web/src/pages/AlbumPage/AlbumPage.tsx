import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type AlbumDetails,
  DOWNLOAD_TARGET_KINDS,
  MATCH_STATES,
  QUEUE_SOURCE_KINDS,
  RADIO_SEED_KINDS,
  type Track,
  albumRepeatOf,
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
import { RepeatChoice } from '@/components/RepeatChoice/RepeatChoice'
import { SongMenu } from '@/components/SongMenu/SongMenu'
import { StartRadio } from '@/components/StartRadio/StartRadio'
import { RowHeart } from '@/components/TrackHeart/TrackHeart'
import { TrackList, type TrailProps } from '@/components/TrackList/TrackList'
import { albumFacts, discFacts } from '@/lib/music'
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

// A track row's own controls: its heart, and its menu.
const AlbumTrackControls = ({ track }: AlbumTrackControlsProps) => (
  <>
    <RowHeart track={track} />
    <SongMenu track={track} />
  </>
)

/**
 * How the discs share the room beside the panel, by how many there are: one
 * is a single list, three take a column each where the screen is wide enough,
 * and any other number goes two by two. The stylesheet reads the name and
 * decides the columns at each width.
 */
const DISC_LAYOUTS = { single: 'single', pair: 'pair', trio: 'trio' } as const

// The layout for each count from none to three; any more pairs up.
const DISC_LAYOUT_BY_COUNT = [
  DISC_LAYOUTS.single,
  DISC_LAYOUTS.single,
  DISC_LAYOUTS.pair,
  DISC_LAYOUTS.trio,
] as const

type Disc = { number: number; tracks: Track[]; startAt: number }

type DiscsOfProps = { tracks: readonly Track[] }

// The album's discs in order, each with its tracks and where its first one stands in the album.
const discsOf = ({ tracks }: DiscsOfProps): Disc[] =>
  [...new Set(tracks.map((track) => track.disc))]
    .toSorted((a, b) => a - b)
    .map((number) => ({
      number,
      tracks: tracks.filter((track) => track.disc === number),
      startAt: tracks.findIndex((track) => track.disc === number),
    }))

type AlbumDiscsProps = {
  tracks: readonly Track[]
  // Plays the album from the track at this place in it.
  onPlay: (startAt: number) => void
  shouldShowArtists: boolean
}

// The tracks by disc: one list for one disc, else each disc under its name and what is on it.
const AlbumDiscs = ({ tracks, onPlay, shouldShowArtists }: AlbumDiscsProps) => {
  const discs = discsOf({ tracks })
  const hasDiscs = discs.length > 1
  return (
    <div
      className={styles.discs}
      data-layout={DISC_LAYOUT_BY_COUNT.at(discs.length) ?? DISC_LAYOUTS.pair}
    >
      {discs.map((disc) => (
        <section
          key={disc.number}
          className={styles.disc}
          aria-label={ALBUM_COPY.disc(disc.number)}
        >
          {hasDiscs && (
            <header className={styles.discHeader}>
              <h2 className={styles.discTitle}>{ALBUM_COPY.disc(disc.number)}</h2>
              <p className={styles.discFacts}>
                {discFacts({ tracks: disc.tracks }).join(COMMON_COPY.separator)}
              </p>
            </header>
          )}
          <TrackList
            tracks={disc.tracks}
            onPlay={(index) => onPlay(disc.startAt + index)}
            shouldShowArtists={shouldShowArtists}
            Trail={AlbumTrackControls}
            hasWideTrail
            label={hasDiscs ? ALBUM_COPY.discTracks(disc.number) : ALBUM_COPY.tracks}
          />
        </section>
      ))}
    </div>
  )
}

type AlbumViewProps = { details: AlbumDetails }

/**
 * The page once its album is known: a panel of the cover, title, artists and
 * facts over the actions (play it now, whether it repeats, then queue it or keep it, and a
 * manager's Fix match and Choose cover at the end), and beside it the tracks by disc.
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
  const repeat = useAudioQueue((store) => albumRepeatOf({ marks: store.marks, id: album.id }))
  const setAlbumRepeat = useAudioQueue((store) => store.setAlbumRepeat)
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

  return (
    <article className={styles.page} aria-labelledby={titleId}>
      <div className={styles.layout}>
        <BackButton
          fallback={links.library({
            libraryId: album.libraryId,
            name: library.data?.name ?? COMMON_COPY.library,
          })}
          className={styles.back}
        />
        <header className={styles.panel}>
          {/* A finger's long press alone: the facts and links it opens are beside the cover too. */}
          {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions */}
          <div className={classNames([styles.cover, coverClass])} {...coverProps}>
            <AlbumCover album={album} sizes={POSTER_SIZES.album} isLarge />
          </div>
          {menu}
          <div className={styles.words}>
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
          </div>
          <div className={styles.actions}>
            <div className={styles.lead}>
              <Button
                tone={BUTTON_TONES.primary}
                size="large"
                icon="play"
                disabled={tracks.length === 0}
                onClick={() => play(0)}
              >
                {COMMON_COPY.play}
              </Button>
              <Button
                size="large"
                icon="shuffle"
                disabled={tracks.length === 0}
                onClick={() => playTracks({ tracks, source, isShuffled: true })}
              >
                {COMMON_COPY.shuffle}
              </Button>
            </div>
            <RepeatChoice
              label={ALBUM_COPY.repeat}
              repeat={repeat}
              onPick={(picked) =>
                setAlbumRepeat({
                  id: album.id,
                  trackIds: tracks.map((track) => track.id),
                  repeat: picked,
                })
              }
            />
            <div className={styles.more}>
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
              <StartRadio
                seed={{ kind: RADIO_SEED_KINDS.album, id: album.id }}
                title={album.title}
              />
              <Button icon="list" disabled={tracks.length === 0} onClick={() => setAdding(true)}>
                {COMMON_COPY.addToPlaylist}
              </Button>
              <FavouriteButton
                isFavourite={details.isFavourite}
                onToggle={favourite.mutate}
                isNamed
              />
              {tracks.length > 0 && (
                <DownloadButton
                  target={{ kind: DOWNLOAD_TARGET_KINDS.album, albumId: album.id }}
                  isNamed
                />
              )}
            </div>
            <AdminOnly>
              <div className={styles.manage}>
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
        </header>

        <AlbumDiscs tracks={tracks} onPlay={play} shouldShowArtists={!isOneArtist} />
      </div>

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
    <Bone shape="title" width="half" />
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
