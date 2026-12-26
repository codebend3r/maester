import { ITEM_TYPES, type MediaItem, cardMarkOf } from '@raven/core'

// What an episode's card says under its picture: the episode's name, and its place.
export type EpisodeWords = { name: string; mark: string | null }

// The words of an episode's card; null for a video that is not a matched episode.
export const episodeWordsOf = (media: MediaItem): EpisodeWords | null => {
  const { item } = media
  if (item === null || item.type !== ITEM_TYPES.episode) return null
  return {
    name: item.title === '' ? media.title : item.title,
    mark: cardMarkOf(item),
  }
}
