import {
  LIBRARY_VIEWS,
  type LibrarySettings,
  type MediaItem,
  SHUFFLE_LENGTH,
  type ShowEntry,
  groupMedia,
  shuffled,
} from '@raven/core'
import { type Slotted, readEntries } from '@/lib/listingSlots'
import { type SeasonEntry, seasonNext } from '@/pages/LibraryPage/seasons'

/**
 * A library's listing: its shows or its seasons (none outside a TV library),
 * then the files listed as files. Shows and files read a page at a time hold
 * a waiting slot in each place whose page is not read yet.
 */
export type Listing = {
  shows: Slotted<ShowEntry>[]
  seasons: SeasonEntry[]
  files: Slotted<MediaItem>[]
}

// What Play, Shuffle and the jump strip see while nothing is listed yet.
export const NOTHING_LISTED: Listing = { shows: [], seasons: [], files: [] }

type PlayQueueProps = {
  settings: LibrarySettings
  listing: Listing
}

/**
 * What Play and Shuffle start, of what is read: a show's or a season's next
 * episode first, then the files in the order the page shows them. Shuffle
 * deals every show's and season's next episode and every file, and lines up
 * `SHUFFLE_LENGTH` of them to play one after another. The settings are coherent with the library's type, so a grouped
 * view is one its type can show.
 */
export const playQueue = ({
  settings,
  listing,
}: PlayQueueProps): {
  playable: boolean
  first: () => MediaItem | undefined
  shuffled: () => MediaItem[]
} => {
  const files = readEntries(listing.files)
  const nextEpisodes = [
    ...readEntries(listing.shows).flatMap((entry) => entry.next ?? []),
    ...listing.seasons.flatMap((entry) => seasonNext(entry) ?? []),
  ]
  const shownFiles =
    settings.view === LIBRARY_VIEWS.grouped
      ? groupMedia({ items: files, by: settings.groupBy }).flatMap((group) => group.items)
      : files
  const choices = [...nextEpisodes, ...files]
  return {
    playable: choices.length > 0,
    first: () => nextEpisodes.at(0) ?? shownFiles.at(0),
    shuffled: () => shuffled({ items: choices }).slice(0, SHUFFLE_LENGTH),
  }
}
