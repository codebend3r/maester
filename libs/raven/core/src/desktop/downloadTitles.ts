import {
  type ItemDetails,
  type ItemSummary,
  ITEM_TYPES,
  type Library,
  type MediaItem,
  RATING_SOURCES,
  type Saga,
  THUMBNAIL_STATES,
} from '@/contract'
import {
  DOWNLOAD_ARTWORK_KINDS,
  DOWNLOAD_KINDS,
  type DownloadArtwork,
  type DownloadCover,
  type DownloadFacts,
  type DownloadGroup,
  type DownloadLibrary,
  DOWNLOAD_GROUP_PREFIXES,
  downloadGroupKey,
} from '@/desktop/downloads'
import { artItemIdOf, episodeCode, itemLabel, mediaLabel, pickScore } from '@/items'

/**
 * What a Download button's target comes to, worked out from what the server said of it: the
 * group, the labels, the order, the pictures and the facts. Every host that keeps downloads
 * (Raven's main, a browser) reads the server its own way and builds its files from these, so a
 * title is filed the same wherever it is kept.
 */

// The most files one ask queues.
export const DOWNLOAD_MAX_FILES = 500

// One file of a title, before it takes its place in the title's group.
export type TitleEntry = { media: MediaItem; label: string; order: number }

type VideoGroup = Exclude<DownloadGroup, { cover: unknown }>

// A video title to download: its group before each file is ordered in it, and its files.
export type TitleDraft = {
  title: string
  group: Omit<VideoGroup, 'order'>
  // The picture every file of the title shows; none leaves each file its own.
  artwork: DownloadArtwork | null
  entries: TitleEntry[]
}

type EpisodePlace = Pick<ItemSummary, 'season' | 'episode'>

type EpisodeLabelProps = EpisodePlace & Pick<ItemSummary, 'title'>

export const episodeLabel = ({ season, episode, title }: EpisodeLabelProps): string => {
  const code = season === null || episode === null ? null : episodeCode({ season, episode })
  return code === null ? title : `${code} ${title}`
}

// The kinds whose files are a show's episodes.
const SHOW_KINDS = [DOWNLOAD_KINDS.episode, DOWNLOAD_KINDS.season, DOWNLOAD_KINDS.show] as const

// How many places a season's episodes take in a group's order.
const SEASON_ORDERS = 10_000

const episodeOrder = ({ season, episode }: EpisodePlace): number =>
  (season ?? 0) * SEASON_ORDERS + (episode ?? 0)

// Where a downloaded episode stands in its show, and its own name.
export type DownloadedEpisode = { season: number; episode: number; name: string }

type DownloadedEpisodeOfProps = { group: DownloadGroup; label: string }

/**
 * The episode a download is, read back from its place in its group and its label; null for a
 * movie, a saga's film, a track, or an episode the server never placed in a season.
 */
export const downloadedEpisodeOf = ({
  group,
  label,
}: DownloadedEpisodeOfProps): DownloadedEpisode | null => {
  if (!SHOW_KINDS.some((kind) => kind === group.kind)) return null
  const season = Math.floor(group.order / SEASON_ORDERS)
  const episode = group.order % SEASON_ORDERS
  if (episode === 0) return null
  const code = `${episodeCode({ season, episode })} `
  // An episode with no season is ordered as season 0's are, but only a special's label carries its code.
  if (season === 0 && !label.startsWith(code)) return null
  return { season, episode, name: label.startsWith(code) ? label.slice(code.length) : label }
}

type ShowGroupKeyProps = Pick<ItemSummary, 'id' | 'type' | 'show'>

// An episode, its season and its show share one group, whichever of them was asked for.
const showGroupKey = ({ id, type, show }: ShowGroupKeyProps): string => {
  if (type === ITEM_TYPES.show)
    return downloadGroupKey({ prefix: DOWNLOAD_GROUP_PREFIXES.show, ids: [id] })
  // The server names no show only for a season or episode it cannot place under one.
  return show === null
    ? downloadGroupKey({ prefix: DOWNLOAD_GROUP_PREFIXES.item, ids: [id] })
    : downloadGroupKey({ prefix: DOWNLOAD_GROUP_PREFIXES.show, ids: [show.id] })
}

const movieGroupKey = (media: MediaItem): string =>
  downloadGroupKey({ prefix: DOWNLOAD_GROUP_PREFIXES.movie, ids: [media.id] })

type PosterOfProps = Pick<ItemSummary, 'id' | 'posterVersion'>

// An item's poster as the page addresses it, or nothing when the server has none.
export const posterOf = ({ id, posterVersion }: PosterOfProps): DownloadArtwork =>
  posterVersion === null
    ? { kind: DOWNLOAD_ARTWORK_KINDS.none }
    : { kind: DOWNLOAD_ARTWORK_KINDS.poster, itemId: id, version: posterVersion }

type CoverOfProps = { cover: DownloadCover | null }

// The album cover a music group shows, or nothing when the server has none.
export const coverOf = ({ cover }: CoverOfProps): DownloadArtwork =>
  cover === null || cover.coverVersion === null
    ? { kind: DOWNLOAD_ARTWORK_KINDS.none }
    : { kind: DOWNLOAD_ARTWORK_KINDS.cover, albumId: cover.albumId, version: cover.coverVersion }

type ThumbnailOfProps = Pick<MediaItem, 'id' | 'thumbnail' | 'thumbnailVersion'>

// A video's frame thumbnail, as the library shows it, or nothing while the server has none ready.
export const thumbnailOf = ({
  id,
  thumbnail,
  thumbnailVersion,
}: ThumbnailOfProps): DownloadArtwork =>
  thumbnail === THUMBNAIL_STATES.ready
    ? { kind: DOWNLOAD_ARTWORK_KINDS.thumbnail, mediaId: id, version: thumbnailVersion }
    : { kind: DOWNLOAD_ARTWORK_KINDS.none }

/**
 * A file's own picture: its movie's or episode's poster, else its frame thumbnail, so a home video
 * with no matched item keeps the picture the library showed it with.
 */
export const artworkOfMedia = (media: MediaItem): DownloadArtwork => {
  if (media.item === null) return thumbnailOf(media)
  const poster = posterOf(media.item)
  return poster.kind === DOWNLOAD_ARTWORK_KINDS.none ? thumbnailOf(media) : poster
}

// What a download keeps of its file so a grid can sort it by any field a library can.
export const factsOf = (media: MediaItem): DownloadFacts => ({
  year: media.item?.year ?? media.year,
  score:
    media.item === null
      ? null
      : (pickScore({ ratings: media.item.ratings, source: RATING_SOURCES.tmdb })?.value ?? null),
  bitrate: media.bitrate,
  pixels: media.width === null || media.height === null ? null : media.width * media.height,
  addedAt: media.addedAt,
  changedAt: media.changedAt,
})

// A library as a download keeps it: private when the server holds it behind its PIN.
export const libraryOf = ({ id, name, settings }: Library): DownloadLibrary => ({
  id,
  name,
  isPrivate: settings.locked,
})

// The item whose art stands for a file: its show's for an episode, its own for a movie.
export const titleItemIdOf = ({ item }: MediaItem): number | null =>
  item === null ? null : artItemIdOf(item)

const episodesOf = (details: ItemDetails): TitleEntry[] =>
  details.children.flatMap((child) =>
    child.type === ITEM_TYPES.episode && child.primary !== null
      ? [{ media: child.primary, label: episodeLabel(child), order: episodeOrder(child) }]
      : [],
  )

// A file asked for by itself: a movie, or an episode under its show.
export const draftOfMedia = (media: MediaItem): TitleDraft => {
  const item = media.item
  const title = mediaLabel(media)
  if (item === null || item.type !== ITEM_TYPES.episode) {
    return {
      title,
      group: { kind: DOWNLOAD_KINDS.movie, key: movieGroupKey(media), title },
      artwork: null,
      entries: [{ media, label: title, order: 0 }],
    }
  }
  return {
    title,
    group: {
      kind: DOWNLOAD_KINDS.episode,
      key: showGroupKey(item),
      title: item.show?.title ?? item.title,
    },
    artwork: null,
    entries: [{ media, label: episodeLabel(item), order: episodeOrder(item) }],
  }
}

// The seasons a host reads before it drafts an item: a show's, one after another; none for any other item.
export const seasonIdsOf = (details: ItemDetails): number[] =>
  details.type === ITEM_TYPES.show
    ? details.children.flatMap((child) => (child.type === ITEM_TYPES.season ? [child.id] : []))
    : []

type DraftOfItemProps = {
  details: ItemDetails
  // The details of each of `seasonIdsOf(details)`, in that order.
  seasons: readonly ItemDetails[]
}

// An item asked for: its first version, a season's episodes, or every season's. Null when it has no file.
export const draftOfItem = ({ details, seasons }: DraftOfItemProps): TitleDraft | null => {
  const [first] = details.versions
  switch (details.type) {
    case ITEM_TYPES.movie: {
      if (first === undefined) return null
      const draft = draftOfMedia(first)
      return {
        ...draft,
        group: {
          kind: DOWNLOAD_KINDS.movie,
          key: movieGroupKey(first),
          title: draft.group.title,
        },
      }
    }
    case ITEM_TYPES.episode:
      if (first === undefined) return null
      return {
        title: itemLabel(details),
        group: {
          kind: DOWNLOAD_KINDS.episode,
          key: showGroupKey(details),
          title: details.show?.title ?? details.title,
        },
        artwork: null,
        entries: [{ media: first, label: episodeLabel(details), order: episodeOrder(details) }],
      }
    case ITEM_TYPES.season:
      return {
        title: itemLabel(details),
        group: {
          kind: DOWNLOAD_KINDS.season,
          key: showGroupKey(details),
          title: details.show?.title ?? details.title,
        },
        artwork: posterOf(details),
        entries: episodesOf(details),
      }
    case ITEM_TYPES.show:
      return {
        title: details.title,
        group: { kind: DOWNLOAD_KINDS.show, key: showGroupKey(details), title: details.title },
        artwork: posterOf(details),
        entries: seasons.flatMap(episodesOf),
      }
    default: {
      const unreachable: never = details.type
      return unreachable
    }
  }
}

type DraftOfSagaProps = { saga: Saga; libraryId: number }

// A saga's films, in the saga's order, each wearing its own poster.
export const draftOfSaga = ({ saga, libraryId }: DraftOfSagaProps): TitleDraft => ({
  title: saga.name,
  group: {
    kind: DOWNLOAD_KINDS.saga,
    key: downloadGroupKey({ prefix: DOWNLOAD_GROUP_PREFIXES.saga, ids: [libraryId, saga.tmdbId] }),
    title: saga.name,
  },
  artwork: null,
  entries: saga.media.map((media, order) => ({ media, label: mediaLabel(media), order })),
})

// Both episodes of a two-episode file name that one file as their `primary`: it is fetched once, as the first.
export const oncePerFile = <E extends Pick<TitleEntry, 'media'>>(entries: readonly E[]): E[] => [
  ...entries
    .reduce(
      (byMedia, entry) =>
        byMedia.has(entry.media.id) ? byMedia : byMedia.set(entry.media.id, entry),
      new Map<number, E>(),
    )
    .values(),
]
