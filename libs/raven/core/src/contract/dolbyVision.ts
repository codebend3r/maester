import { isPosterEntry } from '@/contract/home'
import { isShowEntry } from '@/contract/items'
import { type Infer, isNumber, listOf, object } from '@/schema'

// A show with Dolby Vision episodes: how many of its episodes on disk are, profile 5 or 7.
export const isDolbyVisionShow = object({ entry: isShowEntry, episodes: isNumber })

/**
 * `GET /api/libraries/:id/dolby-vision`: what in a library is Dolby Vision,
 * profile 5, which a browser plays purple and green, or profile 7, a 4K
 * Blu-ray's, which plays as its HDR10 base layer. Its shows by title, each
 * with how many of its episodes are, and every other such file (a movie's, or
 * an episode matched to no show) with its card's poster, by title.
 */
export const isDolbyVisionListing = object({
  shows: listOf(isDolbyVisionShow),
  files: listOf(isPosterEntry),
})

export type DolbyVisionListing = Infer<typeof isDolbyVisionListing>
