import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  MATCH_STATES,
  albumJumpScale,
  type Library,
  MUSIC_SORTS,
  type MusicSort,
  QUEUE_SOURCE_KINDS,
  MUSIC_LIST_PARAMS,
  MUSIC_DEFAULT_ORDERS,
  SORT_DIRECTIONS,
  type SortDirection,
  musicListQuery,
  type AlbumOrdering,
  albumOrderingOf,
  reversedDirection,
} from '@raven/core'
import { Button, useToasts } from '@raven/ui'
import { type Search, isNone, keptRead, useAudioQueue } from '@raven/ui/headless'
import { useCallback, useRef, useState } from 'react'
import { AlbumGrid, AlbumGridSkeleton } from '@/components/AlbumGrid/AlbumGrid'
import { AdminOnly } from '@/components/AdminOnly/AdminOnly'
import { AlbumMatchWhy } from '@/components/AlbumMatchWhy/AlbumMatchWhy'
import { JumpPicker } from '@/components/JumpPicker/JumpPicker'
import { MusicSortPicker } from '@/components/MusicSortPicker/MusicSortPicker'
import { ArtistList, ArtistListSkeleton } from '@/components/ArtistList/ArtistList'
import { InLibrarySlot } from '@/components/LibrarySlot/LibrarySlot'
import { PlayButtons } from '@/components/PlayButtons/PlayButtons'
import { ToolbarSearch } from '@/components/ToolbarSearch/ToolbarSearch'
import { useCanManage } from '@/lib/management'
import { libraryTracks } from '@/lib/music'
import { albumsQuery, artistsQuery } from '@/lib/queries'
import { useAddressSearch } from '@/lib/useSearch'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import { SectionQuery } from '@/pages/LibraryPage/sections/sectionParts'
import styles from '@/pages/LibraryPage/LibraryPage.module.scss'
import { useFilledAddress } from '@/lib/useFilledAddress'
import { api } from '@/lib/api'
import { LIBRARY_SLOTS } from '@/stores/librarySlots'
import { libraryChoiceOf, useLibraryViews } from '@/stores/libraryViews'

type AlbumsToolbarProps = {
  library: Library
  search: Search
  sort: MusicSort
  order: SortDirection
  seed: number
  onSort: (sort: MusicSort) => void
  onOrder: () => void
  // Whether there is anything to play.
  isPlayable: boolean
}

// The year as the section opens: read once, so render stays pure.
const useThisYear = (): number => useState(() => new Date().getFullYear())[0]

// Search and the sort in the page's place for a tab's tools, and Play and Shuffle beside the library's name, which queue its tracks in the order shown.
const AlbumsToolbar = ({
  library,
  search,
  sort,
  order,
  seed,
  onSort,
  onOrder,
  isPlayable,
}: AlbumsToolbarProps) => {
  const playTracks = useAudioQueue((store) => store.playTracks)
  const play = useMutation({
    mutationFn: async (isShuffled: boolean) => {
      const tracks = await libraryTracks({
        libraryId: library.id,
        search: search.query,
        sort,
        order,
        seed,
      })
      if (tracks.length === 0) return
      playTracks({
        tracks,
        source: { kind: QUEUE_SOURCE_KINDS.library, id: library.id },
        isShuffled,
      })
    },
  })
  return (
    <>
      <InLibrarySlot name={LIBRARY_SLOTS.play}>
        <PlayButtons
          playable={isPlayable && !play.isPending}
          onPlay={() => play.mutate(false)}
          onShuffle={() => play.mutate(true)}
        />
      </InLibrarySlot>
      <InLibrarySlot name={LIBRARY_SLOTS.tools}>
        <div className={styles.musicToolbar}>
          <ToolbarSearch
            search={search}
            label={LIBRARY_COPY.searchLibrary(library.name)}
            placeholder={LIBRARY_COPY.searchAlbums}
            className={styles.musicSearch}
          />
          <MusicSortPicker
            sort={sort}
            order={order}
            onSort={onSort}
            onReverse={onOrder}
            sortClassName={styles.musicSort}
            orderClassName={styles.musicOrder}
          />
        </div>
      </InLibrarySlot>
      {play.error && (
        <p className={styles.message} role="alert">
          {LIBRARY_COPY.tracksFailed(play.error.message)}
        </p>
      )}
    </>
  )
}

type WithAlbumOrderingProps = { params: URLSearchParams; ordering: AlbumOrdering }

// The address with the albums' sort, the way it runs and, for a random one, its deal written in.
const withAlbumOrdering = ({ params, ordering }: WithAlbumOrderingProps): URLSearchParams => {
  const next = new URLSearchParams(params)
  next.set(MUSIC_LIST_PARAMS.sort, ordering.sort)
  next.set(MUSIC_LIST_PARAMS.order, ordering.order)
  if (ordering.sort === MUSIC_SORTS.random) next.set(MUSIC_LIST_PARAMS.seed, String(ordering.seed))
  return next
}

type AlbumsSectionProps = { library: Library }

// A music library's albums: searched and sorted, with Play and Shuffle.
export const AlbumsSection = ({ library }: AlbumsSectionProps) => {
  const cards = useRef<HTMLDivElement>(null)
  const thisYear = useThisYear()
  const search = useAddressSearch()
  const kept = useLibraryViews(
    ({ choices }) => libraryChoiceOf({ choices, libraryId: library.id }).albums,
  )
  const remember = useLibraryViews((state) => state.remember)
  // The address with the albums' kept sort written in, when it names none of its own.
  const fill = useCallback(
    (params: URLSearchParams) =>
      kept === undefined || params.has(MUSIC_LIST_PARAMS.sort)
        ? params
        : withAlbumOrdering({ params, ordering: kept }),
    [kept],
  )
  const { filled, setAddress } = useFilledAddress(fill)
  const decoded = musicListQuery.decode(filled.toString())
  const sort = filled.has(MUSIC_LIST_PARAMS.sort) ? decoded.sort : MUSIC_SORTS.release
  const order = decoded.order ?? MUSIC_DEFAULT_ORDERS[sort]
  const seed = decoded.seed ?? 0
  const pick = (ordering: AlbumOrdering) => {
    remember({ libraryId: library.id, choice: { albums: ordering } })
    setAddress((previous) => withAlbumOrdering({ params: previous, ordering }))
  }
  const setSort = (next: MusicSort) => pick(albumOrderingOf(next))
  const reverse = () => pick({ sort, order: reversedDirection(order), seed })
  const albums = useQuery(
    albumsQuery({ libraryId: library.id, search: search.query, sort, order, seed }),
  )
  const scale = albumJumpScale({
    sort,
    direction: order,
    albums: albums.data ?? [],
    thisYear,
  })
  return (
    <div
      ref={cards}
      className={
        albums.data?.length && scale ? `${styles.section} ${styles.withJump}` : styles.section
      }
    >
      <AlbumsToolbar
        library={library}
        search={search}
        sort={sort}
        order={order}
        seed={seed}
        onSort={setSort}
        onOrder={reverse}
        isPlayable={(albums.data?.length ?? 0) > 0}
      />
      {albums.data && <output>{LIBRARY_COPY.albumCount(albums.data.length)}</output>}
      <SectionQuery
        query={keptRead(albums)}
        shape={<AlbumGridSkeleton />}
        isEmpty={isNone}
        empty={
          search.query
            ? LIBRARY_COPY.noAlbumMatches({ name: library.name, query: search.query })
            : LIBRARY_COPY.noAlbums(library.name)
        }
      >
        {(listed) => (
          <>
            <AlbumGrid albums={listed} sort={sort} />
            {scale && <JumpPicker scale={scale} scope={cards} />}
          </>
        )}
      </SectionQuery>
    </div>
  )
}

type UnmatchedAlbumsSectionProps = { library: Library }

// Albums whose MusicBrainz match pass found no confident release, alphabetically.
export const UnmatchedAlbumsSection = ({ library }: UnmatchedAlbumsSectionProps) => {
  const cards = useRef<HTMLDivElement>(null)
  const thisYear = useThisYear()
  const queryClient = useQueryClient()
  const list = albumsQuery({
    libraryId: library.id,
    search: '',
    sort: MUSIC_SORTS.title,
    order: SORT_DIRECTIONS.ascending,
    seed: 0,
  })
  const albums = useQuery({
    ...list,
    refetchInterval: (current) =>
      current.state.data?.some((album) => album.match === MATCH_STATES.pending) ? 2000 : false,
  })
  const unmatched = albums.data?.filter((album) => album.match === MATCH_STATES.unmatched)
  const scale = albumJumpScale({
    sort: MUSIC_SORTS.title,
    direction: SORT_DIRECTIONS.ascending,
    albums: unmatched ?? [],
    thisYear,
  })
  const showToast = useToasts((state) => state.show)
  const canManage = useCanManage()
  // Each outcome arrives as a notification; the list follows the library's events as albums change.
  const smartMatch = useMutation({
    mutationFn: () => api.smartMatchAlbums(library.id),
    onSuccess: ({ albums: count }) => {
      showToast(LIBRARY_COPY.smartMatchStarted(count))
      return queryClient.invalidateQueries({ queryKey: list.queryKey })
    },
  })
  return (
    <div ref={cards} className={scale ? `${styles.section} ${styles.withJump}` : styles.section}>
      <div className={styles.playlistsToolbar}>
        <AdminOnly>
          <Button
            icon="wand"
            disabled={smartMatch.isPending || (unmatched?.length ?? 0) === 0}
            onClick={() => smartMatch.mutate()}
          >
            {LIBRARY_COPY.smartMatchAlbums}
          </Button>
        </AdminOnly>
      </div>
      {smartMatch.error && (
        <p className={styles.message} role="alert">
          {smartMatch.error.message}
        </p>
      )}
      <SectionQuery
        query={keptRead({ data: unmatched, error: albums.error })}
        shape={<AlbumGridSkeleton />}
        isEmpty={isNone}
        empty={LIBRARY_COPY.noUnmatchedAlbums(library.name)}
      >
        {(listed) => (
          <>
            {/* Why each is unmatched is asked of an owner-only route, so only who may manage sees it. */}
            <AlbumGrid
              albums={listed}
              sort={MUSIC_SORTS.title}
              hint={canManage ? AlbumMatchWhy : undefined}
            />
            {scale && <JumpPicker scale={scale} scope={cards} />}
          </>
        )}
      </SectionQuery>
    </div>
  )
}

type ArtistsSectionProps = { library: Library }

// A music library's album artists by name, each with how many of its albums are theirs and their tracks.
export const ArtistsSection = ({ library }: ArtistsSectionProps) => {
  const search = useAddressSearch()
  const artists = useQuery(artistsQuery({ libraryId: library.id, search: search.query }))
  return (
    <div className={styles.section}>
      <InLibrarySlot name={LIBRARY_SLOTS.tools}>
        <div className={styles.musicToolbar}>
          <ToolbarSearch
            search={search}
            label={LIBRARY_COPY.searchArtists}
            placeholder={LIBRARY_COPY.searchArtists}
            className={styles.musicSearch}
          />
        </div>
      </InLibrarySlot>
      <SectionQuery
        query={keptRead(artists)}
        shape={<ArtistListSkeleton />}
        loading={LIBRARY_COPY.loadingArtists}
        isEmpty={isNone}
        empty={LIBRARY_COPY.noArtists(library.name)}
      >
        {(listed) => <ArtistList artists={listed} label={LIBRARY_COPY.artists} />}
      </SectionQuery>
    </div>
  )
}
