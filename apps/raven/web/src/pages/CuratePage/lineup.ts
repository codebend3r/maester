import {
  HERO_TYPES,
  type Hero,
  type HeroEntry,
  ITEM_IMAGE_KINDS,
  type ItemSummary,
  type Library,
  artistNames,
  heroPickOf,
  heroPicksOf,
  isSamePick,
} from '@raven/core'
import { api } from '@/lib/api'
import { CURATE_COPY } from '@/pages/CuratePage/copy'
import { HERO_SHAPES, type FeaturedShape } from '@/pages/HomePage/featured'
import { COMMON_COPY } from '@/lib/copy'

// One title of the lineup or of a search, as a row on Curate shows it.
export type LineupRow = {
  key: string
  title: string
  // What it is and where: "Movie · Family movies".
  detail: string
  // Its poster or cover, or null when it has none to show.
  picture: string | null
  shape: FeaturedShape
}

type PartsOf = { title: string; note: string | null; picture: string | null }

const posterOf = (item: ItemSummary): string | null =>
  api.itemImageUrl({ id: item.id, kind: ITEM_IMAGE_KINDS.poster, version: item.posterVersion })

// The title, a short note (a year, or an album's artists) and the picture of an entry.
const partsOf = (entry: HeroEntry): PartsOf => {
  switch (entry.type) {
    case HERO_TYPES.shows:
      return {
        title: entry.entry.show.title,
        note: entry.entry.show.year === null ? null : String(entry.entry.show.year),
        picture: posterOf(entry.entry.show),
      }
    case HERO_TYPES.media:
      return {
        title: entry.media.item?.title ?? entry.media.title,
        note: entry.media.item?.year == null ? null : String(entry.media.item.year),
        picture: entry.media.item ? posterOf(entry.media.item) : null,
      }
    case HERO_TYPES.albums:
      return {
        title: entry.album.title,
        note: artistNames(entry.album),
        picture: api.albumCoverUrl({
          albumId: entry.album.id,
          coverVersion: entry.album.coverVersion,
        }),
      }
    default: {
      const unknown: never = entry
      return unknown
    }
  }
}

type RowOfProps = { entry: HeroEntry; libraries: readonly Library[] }

// An entry as a row: its title, what it is, its year or artists and its library, and its picture.
export const rowOf = ({ entry, libraries }: RowOfProps): LineupRow => {
  const { title, note, picture } = partsOf(entry)
  const library = libraries.find(({ id }) => id === entry.libraryId)?.name ?? null
  const pick = heroPickOf(entry)
  return {
    key: pick === null ? `${entry.type}:${entry.libraryId}` : `${pick.kind}:${pick.id}`,
    title,
    detail: [CURATE_COPY.kinds[entry.type], note, library]
      .filter((part): part is string => part !== null && part !== '')
      .join(COMMON_COPY.separator),
    picture,
    shape: HERO_SHAPES[entry.type],
  }
}

type IsInLineupProps = { entries: Hero; entry: HeroEntry }

// Whether `entry` already stands in `entries`, however it was found.
export const isInLineup = ({ entries, entry }: IsInLineupProps): boolean => {
  const pick = heroPickOf(entry)
  return pick !== null && heroPicksOf(entries).some((each) => isSamePick({ a: each, b: pick }))
}

type MoveProps = { entries: Hero; from: number; to: number }

// The lineup with the entry at `from` put at `to`; the same lineup when either is out of it.
export const moveEntry = ({ entries, from, to }: MoveProps): Hero => {
  const entry = entries[from]
  if (entry === undefined || to < 0 || to >= entries.length) return entries
  return entries.toSpliced(from, 1).toSpliced(to, 0, entry)
}

type RemoveProps = { entries: Hero; index: number }

export const removeEntry = ({ entries, index }: RemoveProps): Hero => entries.toSpliced(index, 1)

type AddProps = { entries: Hero; entry: HeroEntry }

// The lineup with `entry` last, unless it is in it already.
export const addEntry = ({ entries, entry }: AddProps): Hero =>
  isInLineup({ entries, entry }) ? entries : [...entries, entry]
