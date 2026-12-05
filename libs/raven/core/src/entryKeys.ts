import type {
  AlbumSummary,
  EpisodeSummary,
  ItemSummary,
  MediaItem,
  Saga,
  SeasonSummary,
} from '@/contract'

// How a card names its entry, as `data-entry`: the jump strip and select mode find it by this.
export const mediaEntryKey = (media: Pick<MediaItem, 'id'>): string => `media:${media.id}`
export const showEntryKey = (show: Pick<ItemSummary, 'id'>): string => `show:${show.id}`
export const seasonEntryKey = (season: Pick<SeasonSummary, 'id'>): string => `season:${season.id}`
export const episodeEntryKey = (episode: Pick<EpisodeSummary, 'id'>): string =>
  `episode:${episode.id}`
export const albumEntryKey = (album: Pick<AlbumSummary, 'id'>): string => `album:${album.id}`
export const sagaEntryKey = (saga: Pick<Saga, 'tmdbId'>): string => `saga:${saga.tmdbId}`
