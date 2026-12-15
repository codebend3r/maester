import type { QueryKey } from '@tanstack/react-query'
import {
  type Account,
  type AlbumDetails,
  type AlbumSummary,
  type Artist,
  type ArtistDetails,
  type Duplicate,
  type Duplicates,
  HOME_ROW_TYPES,
  HOME_SHELF_TYPES,
  type Hero,
  type HeroCuration,
  ITEM_TYPES,
  type HistoryEntry,
  type Home,
  type HomeSearch,
  type HomeRow,
  type HomeShelf,
  type ItemChild,
  type ItemDetails,
  type ItemSummary,
  type Library,
  type LibrarySettings,
  type MediaItem,
  type MediaPage,
  type MemberStatusChange,
  type PlaylistDetails,
  type PlaylistSummary,
  type PosterEntry,
  type Saga,
  type ShowListing,
  type ShowListingIndex,
  type Track,
  firstEpisodeIn,
  isBarelyStarted,
  firstSeasonIn,
  episodesOf,
  seasonsOf,
} from '@raven/core'
import { type Edit, editAll, editKey } from '@/query/optimistic'
import { queryKeys, wholeListings } from '@/query/queryClient'

/**
 * What each change looks like in the cache before the server answers, named
 * for the change, as `invalidate.ts` names what is read again after it. Each
 * update hands back the very same data where it changes nothing, so a query
 * that does not hold what changed is left alone.
 */

type MapWhereProps<T> = {
  items: T[]
  matches: (item: T) => boolean
  change: (item: T) => T
}

// `items` with `change` made to each one `matches`, or the very same list where none does.
const mapWhere = <T>({ items, matches, change }: MapWhereProps<T>): T[] => {
  if (!items.some(matches)) return items
  return items.map((item) => (matches(item) ? change(item) : item))
}

type KeepWhereProps<T> = {
  items: T[]
  keeps: (item: T) => boolean
}

// `items` that `keeps` keeps, or the very same list where it keeps them all.
const keepWhere = <T>({ items, keeps }: KeepWhereProps<T>): T[] => {
  const kept = items.filter(keeps)
  return kept.length === items.length ? items : kept
}

type WithoutEntryProps = {
  entries: PosterEntry[]
  id: number
}

// Poster entries without video `id`'s.
export const withoutEntry = ({ entries, id }: WithoutEntryProps): PosterEntry[] =>
  entries.filter((entry) => entry.media.id !== id)

type WithoutIdProps<T> = { items: T[]; id: number }

// `items` without the one whose `id` is `id`, or the very same list where none is.
const withoutId = <T extends { id: number }>({ items, id }: WithoutIdProps<T>): T[] =>
  keepWhere({ items, keeps: (item) => item.id !== id })

type ItemFavouriteEditsProps = {
  item: ItemDetails
  favourite: boolean
}

/**
 * A show or season marked or unmarked as a favourite: its own page, and
 * the favourites, which an unmarked one leaves. A marked one joins them once
 * read again, since the page's details are not a card's summary.
 */
export const itemFavouriteEdits = ({ item, favourite }: ItemFavouriteEditsProps): Edit[] => [
  editKey<ItemDetails>({
    queryKey: queryKeys.item(item.id),
    update: (details) => (details.favourite === favourite ? details : { ...details, favourite }),
  }),
  // Every list of favourite titles, the one across libraries and each library's own.
  editAll<ItemSummary[]>({
    filters: { queryKey: queryKeys.favouriteTitles },
    update: (titles) => (favourite ? titles : withoutId({ items: titles, id: item.id })),
  }),
]

type VideoPlacesProps = {
  media: MediaItem
  // Whether a file is one the change reaches and still differs from it.
  matches: (item: MediaItem) => boolean
  change: (item: MediaItem) => MediaItem
  // What In progress, a library's and home's, does with the video.
  inProgress: (entries: PosterEntry[]) => PosterEntry[]
  // What the favourites, across libraries and the library's own, do with it.
  favourites: (entries: PosterEntry[]) => PosterEntry[]
}

type MarkEntriesProps = Pick<VideoPlacesProps, 'matches' | 'change'>

// Entries (posters, history, a card's files) with `change` made to the video of each one `matches`.
const markEntriesWith =
  ({ matches, change }: MarkEntriesProps) =>
  <T extends { media: MediaItem }>(entries: T[]): T[] =>
    mapWhere({
      items: entries,
      matches: (entry) => matches(entry.media),
      change: (entry) => ({ ...entry, media: change(entry.media) }),
    })

/**
 * Wherever a video's file shows a heart or a watched mark: its library's listings, read whole or
 * a page at a time, the files not matched a TV library's listing and index hold, files not
 * matched, In progress, the favourites, home and its searches, and its item's versions.
 */
const videoPlaces = ({
  media,
  matches,
  change,
  inProgress,
  favourites,
}: VideoPlacesProps): Edit[] => {
  const { libraryId } = media
  const all = (items: MediaItem[]): MediaItem[] => mapWhere({ items, matches, change })
  const shelves = (held: HomeShelf[]): HomeShelf[] =>
    mapWhere({
      items: held,
      matches: (shelf) => shelf.type === HOME_SHELF_TYPES.media && shelf.media.some(matches),
      change: (shelf) =>
        shelf.type === HOME_SHELF_TYPES.media ? { ...shelf, media: all(shelf.media) } : shelf,
    })
  const withUnmatched = <T extends Pick<ShowListing, 'unmatched'>>(listing: T): T => {
    const unmatched = all(listing.unmatched)
    return unmatched === listing.unmatched ? listing : { ...listing, unmatched }
  }
  return [
    editAll<MediaItem[]>({ filters: wholeListings(queryKeys.mediaLists(libraryId)), update: all }),
    editAll<MediaPage>({
      filters: { queryKey: queryKeys.mediaPages(libraryId) },
      update: (page) => {
        const items = all(page.items)
        return items === page.items ? page : { ...page, items }
      },
    }),
    editAll<ShowListing>({
      filters: wholeListings(queryKeys.showLists(libraryId)),
      update: withUnmatched,
    }),
    editAll<ShowListingIndex>({
      filters: { queryKey: queryKeys.showIndexes(libraryId) },
      update: withUnmatched,
    }),
    editKey<MediaItem[]>({ queryKey: queryKeys.unmatched(libraryId), update: all }),
    editKey<PosterEntry[]>({ queryKey: queryKeys.inProgress(libraryId), update: inProgress }),
    editKey<PosterEntry[]>({ queryKey: queryKeys.favourites, update: favourites }),
    editKey<PosterEntry[]>({
      queryKey: queryKeys.libraryFavourites(libraryId),
      update: favourites,
    }),
    editKey<Home>({
      queryKey: queryKeys.home,
      update: (home) => {
        const progressing = inProgress(home.inProgress)
        const shelved = shelves(home.shelves)
        return progressing === home.inProgress && shelved === home.shelves
          ? home
          : { ...home, inProgress: progressing, shelves: shelved }
      },
    }),
    editKey<PosterEntry[]>({ queryKey: queryKeys.homeInProgress, update: inProgress }),
    editAll<HomeRow>({
      filters: { queryKey: queryKeys.homeRows },
      update: (row) => (row.type === HOME_ROW_TYPES.media ? (shelves([row])[0] ?? row) : row),
    }),
    editAll<HomeSearch>({ filters: { queryKey: queryKeys.homeSearches }, update: shelves }),
    ...(media.item
      ? [
          editKey<ItemDetails>({
            queryKey: queryKeys.item(media.item.id),
            update: (details) => {
              const versions = all(details.versions)
              if (versions === details.versions) return details
              return { ...details, versions }
            },
          }),
        ]
      : []),
  ]
}

type FavouriteEditsProps = {
  media: MediaItem
  favourite: boolean
}

/**
 * A video marked or unmarked as a favourite wherever a heart or its menu
 * shows it: its own record and every place `videoPlaces` names, the
 * favourites among them, which an unmarked one leaves. Its history, sagas
 * and duplicates follow once read again.
 */
export const favouriteEdits = ({ media, favourite }: FavouriteEditsProps): Edit[] => {
  const matches = (item: MediaItem): boolean => item.id === media.id
  const mark = (item: MediaItem): MediaItem => ({ ...item, favourite })
  const markEntries = markEntriesWith({ matches, change: mark })
  return [
    editKey<MediaItem>({ queryKey: queryKeys.mediaItem(media.id), update: mark }),
    ...videoPlaces({
      media,
      matches,
      change: mark,
      inProgress: markEntries,
      favourites: (entries) =>
        favourite
          ? markEntries(entries)
          : keepWhere({ items: entries, keeps: (entry) => entry.media.id !== media.id }),
    }),
  ]
}

type WatchedEditsProps = {
  media: MediaItem
  watched: boolean
}

/**
 * A card marked watched or unwatched, wherever one of its files shows: the
 * same places as `favouriteEdits` reaches, plus sagas, duplicates, history.
 * Marking clears every resume spot on the card either way, so the position
 * goes to 0 and the card leaves In progress. A card is the files of one
 * movie that share it, else a file by itself.
 */
export const watchedEdits = ({ media, watched }: WatchedEditsProps): Edit[] => {
  const { libraryId } = media
  const isOnCard = (item: MediaItem): boolean =>
    item.libraryId === libraryId &&
    (media.item == null
      ? item.id === media.id
      : item.item?.id === media.item.id && item.card === media.card)
  const needsMark = (item: MediaItem): boolean =>
    isOnCard(item) && (item.watched !== watched || item.position !== 0)
  const mark = (item: MediaItem): MediaItem => ({ ...item, watched, position: 0 })
  const dropEntries = (entries: PosterEntry[]): PosterEntry[] =>
    keepWhere({ items: entries, keeps: (entry) => !isOnCard(entry.media) })
  const markAll = (items: MediaItem[]): MediaItem[] =>
    mapWhere({ items, matches: needsMark, change: mark })
  const markEntries = markEntriesWith({ matches: needsMark, change: mark })
  const markSagas = (sagas: Saga[]): Saga[] =>
    mapWhere({
      items: sagas,
      matches: (saga) => saga.media.some(needsMark),
      change: (saga) => ({ ...saga, media: markAll(saga.media) }),
    })
  const markDuplicate = (duplicate: Duplicate): Duplicate => ({
    ...duplicate,
    cards: duplicate.cards.map((card) => ({
      entry: needsMark(card.entry.media)
        ? { ...card.entry, media: mark(card.entry.media) }
        : card.entry,
      files: markEntries(card.files),
    })),
  })
  const markDuplicates = (duplicates: Duplicates): Duplicates =>
    mapWhere({
      items: duplicates,
      matches: (duplicate) =>
        duplicate.cards.some(
          (card) => needsMark(card.entry.media) || card.files.some((file) => needsMark(file.media)),
        ),
      change: markDuplicate,
    })
  return [
    editAll<MediaItem>({
      // A video's own record, not its tracks or subtitles, which share the prefix.
      filters: {
        queryKey: queryKeys.allMedia,
        predicate: (query) => query.queryKey.length === 2,
      },
      update: (item) => (needsMark(item) ? mark(item) : item),
    }),
    ...videoPlaces({
      media,
      matches: needsMark,
      change: mark,
      inProgress: dropEntries,
      favourites: markEntries,
    }),
    editKey<Saga[]>({ queryKey: queryKeys.sagas(libraryId), update: markSagas }),
    editKey<Duplicates>({ queryKey: queryKeys.duplicates(libraryId), update: markDuplicates }),
    // The library's history, and the one across every library.
    editAll<HistoryEntry[]>({
      filters: { queryKey: queryKeys.historyLists(libraryId) },
      update: markEntries,
    }),
    editAll<HistoryEntry[]>({
      filters: { queryKey: queryKeys.historyLists(null) },
      update: markEntries,
    }),
  ]
}

// How far through a video its spot is the server's alone to say: near the end it may count as watched.
const NEAR_END = 0.9

type SpotEditsProps = { media: MediaItem; position: number }

/**
 * A spot the player saved, shown before any list is read again: the video leads In progress,
 * its library's and home's, at that spot, so Continue watching holds it the moment the player
 * closes. The server keeps no spot for the first few seconds, and may count a video near its
 * end as watched by the library's own rule, so those are left for the read after the save.
 */
export const spotEdits = ({ media, position }: SpotEditsProps): Edit[] => {
  const isNearEnd = media.duration != null && position >= media.duration * NEAR_END
  if (isNearEnd || isBarelyStarted({ position, duration: media.duration })) return []
  const lead = (entries: PosterEntry[]): PosterEntry[] => {
    const [first] = entries
    const held = entries.find((entry) => entry.media.id === media.id)
    if (held !== undefined && held === first && held.media.position === position) return entries
    const entry: PosterEntry = {
      media: { ...(held?.media ?? media), position },
      poster: held?.poster ?? null,
    }
    return [entry, ...entries.filter((other) => other !== held)]
  }
  return [
    editKey<PosterEntry[]>({ queryKey: queryKeys.inProgress(media.libraryId), update: lead }),
    editKey<PosterEntry[]>({ queryKey: queryKeys.homeInProgress, update: lead }),
    editKey<Home>({
      queryKey: queryKeys.home,
      update: (home) => {
        const inProgress = lead(home.inProgress)
        return inProgress === home.inProgress ? home : { ...home, inProgress }
      },
    }),
  ]
}

type ItemWatchedEditsProps = {
  itemId: number
  watched: boolean
}

type MarkEpisodesProps = {
  details: ItemDetails
  watched: boolean
}

type MarkFileProps = {
  file: MediaItem | null
  watched: boolean
}

// An episode's file marked as the episode was, and no longer holding a spot.
const markFile = ({ file, watched }: MarkFileProps): MediaItem | null =>
  file === null ? null : { ...file, watched, position: 0 }

type MarkEpisodeProps = {
  child: ItemChild
  watched: boolean
}

const markEpisode = ({ child, watched }: MarkEpisodeProps): ItemChild => {
  if (child.type !== ITEM_TYPES.episode) return child
  return { ...child, watched, primary: markFile({ file: child.primary, watched }) }
}

// A season's episodes, and the file each plays, marked as the season was.
const markEpisodes = ({ details, watched }: MarkEpisodesProps): ItemDetails => {
  const children = mapWhere<ItemChild>({
    items: details.children,
    matches: (child) =>
      child.type === ITEM_TYPES.episode &&
      (child.watched !== watched || (child.primary?.position ?? 0) !== 0),
    change: (child) => markEpisode({ child, watched }),
  })
  return children === details.children ? details : { ...details, children }
}

type CountedProps = {
  episodeCount: number
  watched: boolean
}

// How many of a season's episodes count as watched once it is marked.
const countedOf = ({ episodeCount, watched }: CountedProps): number => (watched ? episodeCount : 0)

type MarkSeasonsProps = {
  details: ItemDetails
  watched: boolean
  seasonId?: number
}

/**
 * A show's seasons, each counted all watched or none; only the season
 * `seasonId` names when one is given.
 */
const markSeasons = ({ details, watched, seasonId }: MarkSeasonsProps): ItemDetails => {
  const isNamed = (child: ItemChild): boolean => seasonId === undefined || child.id === seasonId
  const children = mapWhere<ItemChild>({
    items: details.children,
    matches: (child) =>
      child.type === ITEM_TYPES.season &&
      isNamed(child) &&
      child.watchedCount !== countedOf({ episodeCount: child.episodeCount, watched }),
    change: (child) =>
      child.type === ITEM_TYPES.season
        ? { ...child, watchedCount: countedOf({ episodeCount: child.episodeCount, watched }) }
        : child,
  })
  return children === details.children ? details : { ...details, children }
}

type NextEditProps = { showId: number; first: ItemChild | undefined; watched: boolean }

// The episode a show plays next: none once all is watched, the first again once none is.
const nextEdit = ({ showId, first, watched }: NextEditProps): Edit =>
  editKey<MediaItem | null>({
    queryKey: queryKeys.nextEpisode(showId),
    update: (next) => {
      if (watched) return null
      if (first?.type !== ITEM_TYPES.episode) return next
      return first.primary ?? next
    },
  })

/**
 * A whole show or season marked watched or unwatched, from what its pages
 * already hold: the season's episodes, the show's seasons and counts, and
 * the episode a show plays next, which is none once all is watched and the
 * first again once none is. A title whose page is not cached is left to be
 * read again.
 */
export const itemWatchedEdits = ({ itemId, watched }: ItemWatchedEditsProps): Edit[] => [
  {
    plan: (queryClient) => {
      const details = queryClient.getQueryData<ItemDetails>(queryKeys.item(itemId))
      if (details === undefined) return []
      const edits: Edit[] = (() => {
        if (details.type === ITEM_TYPES.season) {
          const showId = details.show?.id ?? null
          return [
            editKey<ItemDetails>({
              queryKey: queryKeys.item(itemId),
              update: (held) => markEpisodes({ details: held, watched }),
            }),
            ...(showId === null
              ? []
              : [
                  editKey<ItemDetails>({
                    queryKey: queryKeys.item(showId),
                    update: (held) => markSeasons({ details: held, watched, seasonId: itemId }),
                  }),
                ]),
          ]
        }
        if (details.type === ITEM_TYPES.show) {
          const seasons = seasonsOf(details)
          const firstSeason = firstSeasonIn(seasons)
          const firstDetails =
            firstSeason === undefined
              ? undefined
              : queryClient.getQueryData<ItemDetails>(queryKeys.item(firstSeason.id))
          return [
            editKey<ItemDetails>({
              queryKey: queryKeys.item(itemId),
              update: (held) => markSeasons({ details: held, watched }),
            }),
            ...seasons.map((season) =>
              editKey<ItemDetails>({
                queryKey: queryKeys.item(season.id),
                update: (held) => markEpisodes({ details: held, watched }),
              }),
            ),
            nextEdit({
              showId: itemId,
              first:
                firstDetails === undefined ? undefined : firstEpisodeIn(episodesOf(firstDetails)),
              watched,
            }),
          ]
        }
        return []
      })()
      return edits.flatMap((change) => change.plan(queryClient))
    },
  },
]

type LibraryOrderEditsProps = { ids: readonly number[] }

type RankOfProps = LibraryOrderEditsProps & { library: Library }

const rankOf = ({ ids, library }: RankOfProps): number => {
  const place = ids.indexOf(library.id)
  return place === -1 ? ids.length : place
}

/**
 * The libraries were put in the order of `ids`: the list the side menu and
 * the Libraries page read. A library `ids` leaves out follows the rest.
 */
export const libraryOrderEdits = ({ ids }: LibraryOrderEditsProps): Edit[] => [
  editKey<Library[]>({
    queryKey: queryKeys.libraries,
    update: (libraries) => {
      const ordered = libraries.toSorted(
        (a, b) => rankOf({ ids, library: a }) - rankOf({ ids, library: b }),
      )
      return ordered.every((library, index) => library === libraries[index]) ? libraries : ordered
    },
  }),
]

type LibrarySettingsEditsProps = {
  libraryId: number
  change: Partial<LibrarySettings>
}

// A library's settings changed: on its own page, and in the libraries list the side menu reads.
export const librarySettingsEdits = ({ libraryId, change }: LibrarySettingsEditsProps): Edit[] => {
  const settle = (library: Library): Library => ({
    ...library,
    settings: { ...library.settings, ...change },
  })
  return [
    editKey<Library>({ queryKey: queryKeys.library(libraryId), update: settle }),
    editKey<Library[]>({
      queryKey: queryKeys.libraries,
      update: (libraries) =>
        mapWhere({
          items: libraries,
          matches: (library) => library.id === libraryId,
          change: settle,
        }),
    }),
  ]
}

type MarkedEditsProps = {
  // The album's or artist's page.
  detailsKey: QueryKey
  // The favourite albums or artists.
  listKey: QueryKey
  id: number
  favourite: boolean
}

/**
 * An album or artist marked or unmarked as a favourite: its page, and its
 * favourites list, which an unmarked one leaves. A marked one joins it once
 * read again, as the list's order is the server's.
 */
const markedEdits = <Details extends { isFavourite: boolean }, Listed extends { id: number }>({
  detailsKey,
  listKey,
  id,
  favourite,
}: MarkedEditsProps): Edit[] => [
  editKey<Details>({
    queryKey: detailsKey,
    update: (details) =>
      details.isFavourite === favourite ? details : { ...details, isFavourite: favourite },
  }),
  editKey<Listed[]>({
    queryKey: listKey,
    update: (listed) => (favourite ? listed : withoutId({ items: listed, id })),
  }),
]

type AlbumFavouriteEditsProps = { albumId: number; favourite: boolean }

// An album marked or unmarked as a favourite: its page, and the favourite albums.
export const albumFavouriteEdits = ({ albumId, favourite }: AlbumFavouriteEditsProps): Edit[] =>
  markedEdits<AlbumDetails, AlbumSummary>({
    detailsKey: queryKeys.album(albumId),
    listKey: queryKeys.favouriteAlbums,
    id: albumId,
    favourite,
  })

type ArtistFavouriteEditsProps = { artistId: number; favourite: boolean }

// An artist marked or unmarked as a favourite: their page, and the favourite artists.
export const artistFavouriteEdits = ({ artistId, favourite }: ArtistFavouriteEditsProps): Edit[] =>
  markedEdits<ArtistDetails, Artist>({
    detailsKey: queryKeys.artist(artistId),
    listKey: queryKeys.favouriteArtists,
    id: artistId,
    favourite,
  })

type PlaylistLineEditProps = {
  id: number
  change: (playlist: PlaylistSummary) => PlaylistSummary
}

// The playlist `id`'s line in the list of the account's playlists, with `change` made to it.
const playlistLineEdit = ({ id, change }: PlaylistLineEditProps): Edit =>
  editKey<PlaylistSummary[]>({
    queryKey: queryKeys.playlistList,
    update: (playlists) =>
      mapWhere({ items: playlists, matches: (playlist) => playlist.id === id, change }),
  })

// How long `tracks` play together, a track of unknown length counting none.
const durationOf = (tracks: readonly Track[]): number =>
  tracks.reduce((total, track) => total + (track.duration ?? 0), 0)

type PlaylistRenameEditsProps = { id: number; name: string }

// A playlist renamed: its page, and the list of the account's playlists.
export const playlistRenameEdits = ({ id, name }: PlaylistRenameEditsProps): Edit[] => {
  const rename = (playlist: PlaylistSummary): PlaylistSummary =>
    playlist.name === name ? playlist : { ...playlist, name }
  return [
    editKey<PlaylistDetails>({
      queryKey: queryKeys.playlist(id),
      update: (details) => {
        const playlist = rename(details.playlist)
        return playlist === details.playlist ? details : { ...details, playlist }
      },
    }),
    playlistLineEdit({ id, change: rename }),
  ]
}

type PlaylistTracksEditsProps = { id: number; tracks: readonly Track[] }

/**
 * A playlist's tracks put in a new order, or with one taken out: its page,
 * with its count and length, and its line in the list of playlists.
 */
export const playlistTracksEdits = ({ id, tracks }: PlaylistTracksEditsProps): Edit[] => {
  const trackCount = tracks.length
  const duration = durationOf(tracks)
  const recount = (playlist: PlaylistSummary): PlaylistSummary =>
    playlist.trackCount === trackCount && playlist.duration === duration
      ? playlist
      : { ...playlist, trackCount, duration }
  return [
    editKey<PlaylistDetails>({
      queryKey: queryKeys.playlist(id),
      update: (details) => ({
        playlist: recount(details.playlist),
        tracks: [...tracks],
      }),
    }),
    playlistLineEdit({ id, change: recount }),
  ]
}

type PlaylistAppendEditsProps = { id: number; tracks: readonly Track[] }

/**
 * Tracks added to the end of a playlist: its page, with its count and length,
 * and its line in the list of playlists.
 */
export const playlistAppendEdits = ({ id, tracks }: PlaylistAppendEditsProps): Edit[] => {
  if (tracks.length === 0) return []
  const added = durationOf(tracks)
  const grow = (playlist: PlaylistSummary): PlaylistSummary => ({
    ...playlist,
    trackCount: playlist.trackCount + tracks.length,
    duration: playlist.duration + added,
  })
  return [
    editKey<PlaylistDetails>({
      queryKey: queryKeys.playlist(id),
      update: (details) => ({
        playlist: grow(details.playlist),
        tracks: [...details.tracks, ...tracks],
      }),
    }),
    playlistLineEdit({ id, change: grow }),
  ]
}

type PlaylistDeleteEditsProps = { id: number }

// A playlist deleted: the list of playlists, which it leaves. Its page goes once the server agrees.
export const playlistDeleteEdits = ({ id }: PlaylistDeleteEditsProps): Edit[] => [
  editKey<PlaylistSummary[]>({
    queryKey: queryKeys.playlistList,
    update: (playlists) => withoutId({ items: playlists, id }),
  }),
]

// The hero's lineup as the admin changed it on Curate: the entries in their new order, none for the newest releases.
export type HeroLineupChange = { entries: Hero }

// The admin's lineup changed: shown at once, curated while it holds any title. The hero follows once read again.
export const heroCurationEdits = ({ entries }: HeroLineupChange): Edit[] => [
  editKey<HeroCuration>({
    queryKey: queryKeys.heroCuration,
    update: (curation) => ({ ...curation, isCurated: entries.length > 0, entries }),
  }),
]

type MemberStatusEditsProps = { userId: string; id: string; change: MemberStatusChange }

// An account approved, revoked or suspended by the owner `userId`: its row moves to its new tab.
export const memberStatusEdits = ({ userId, id, change }: MemberStatusEditsProps): Edit[] => [
  editKey<Account[]>({
    queryKey: queryKeys.members(userId),
    update: (members) =>
      mapWhere({
        items: members,
        matches: (member) => member.id === id && member.status !== change.status,
        change: (member) => ({ ...member, status: change.status }),
      }),
  }),
]
