import {
  type AlbumSummary,
  type AppPath,
  HERO_TYPES,
  type Hero,
  type HeroEntry,
  type ItemSummary,
  type Library,
  type MediaItem,
  type FactPart,
  type ShowEntry,
  type WatchState,
  cardLink,
  cardTitle,
  formatRuntime,
  pictureParts,
  showYears,
  watchLink,
  ITEM_IMAGE_KINDS,
  showEntryPath,
  albumPath,
} from '@raven/core'
import { api } from '@/lib/api'
import { itemPicture } from '@/lib/itemPicture'
import { HOME_COPY } from '@/pages/HomePage/copy'
import { COMMON_COPY } from '@/lib/copy'

// The shape of the picture a title shows in the fan: a film's or a show's poster, or an album's cover.
export const FEATURED_SHAPES = { poster: 'poster', square: 'square' } as const

export type FeaturedShape = (typeof FEATURED_SHAPES)[keyof typeof FEATURED_SHAPES]

// The shape each kind of hero title shows: films and shows a poster, albums their square cover.
export const HERO_SHAPES = {
  [HERO_TYPES.shows]: FEATURED_SHAPES.poster,
  [HERO_TYPES.media]: FEATURED_SHAPES.poster,
  [HERO_TYPES.albums]: FEATURED_SHAPES.square,
} as const satisfies Record<HeroEntry['type'], FeaturedShape>

// One of the titles home's hero shows: what it says, its pictures, and where its buttons go.
export type Featured = {
  key: string
  poster: string
  // The poster at every width it comes in, for the fan, which shows it large.
  posterSrcSet: string | null
  shape: FeaturedShape
  backdrop: string
  // The backdrop at every width it comes in, or null for a picture that comes at one.
  backdropSrcSet: string | null
  // Where it is: "Featured in Movies".
  eyebrow: string
  title: string
  // The release day (or year) and the length, or a show's years and episodes.
  facts: string[]
  // A movie's resolution, range and codec as chips; none for a show, or a file not yet probed.
  picture: FactPart[]
  // Its summary, else its tagline; null when it has neither.
  line: string | null
  // The video Play starts, handed over; null when a show has nothing left to watch.
  play: { to: AppPath; state: WatchState } | null
  details: AppPath
}

/**
 * The poster for the fan and the backdrop for the wash behind it; null for
 * an item missing either, which the hero would have nothing to show for.
 */
const artworkOf = (
  item: ItemSummary,
): Pick<Featured, 'poster' | 'posterSrcSet' | 'backdrop' | 'backdropSrcSet'> | null => {
  const poster = itemPicture({
    id: item.id,
    kind: ITEM_IMAGE_KINDS.poster,
    version: item.posterVersion,
  })
  const backdrop = itemPicture({
    id: item.id,
    kind: ITEM_IMAGE_KINDS.backdrop,
    version: item.backdropVersion,
  })
  if (!poster.url || !backdrop.url) return null
  return {
    poster: poster.url,
    posterSrcSet: poster.srcSet,
    backdrop: backdrop.url,
    backdropSrcSet: backdrop.srcSet,
  }
}

const isFact = (fact: string | null): fact is string => fact != null && fact !== ''

type FromMediaProps = {
  media: MediaItem
  line: string | null
  library: Library
}

const fromMedia = ({ media, line, library }: FromMediaProps): Featured[] => {
  const { item } = media
  if (!item) return []
  const artwork = artworkOf(item)
  if (!artwork) return []
  const { title, date } = cardTitle(media)
  return [
    {
      key: `media:${media.id}`,
      ...artwork,
      shape: HERO_SHAPES[HERO_TYPES.media],
      eyebrow: HOME_COPY.featuredIn(library.name),
      title,
      facts: [date, formatRuntime(media.duration)].filter(isFact),
      picture: pictureParts(media),
      line,
      play: watchLink({ media }),
      details: cardLink({ media, hasPages: true, isOneFile: true }).to,
    },
  ]
}

type FromShowProps = {
  entry: ShowEntry
  line: string | null
  library: Library
}

const fromShow = ({ entry, line, library }: FromShowProps): Featured[] => {
  const { show, next } = entry
  const artwork = artworkOf(show)
  if (!artwork) return []
  return [
    {
      key: `show:${show.id}`,
      ...artwork,
      shape: HERO_SHAPES[HERO_TYPES.shows],
      eyebrow: HOME_COPY.featuredIn(library.name),
      title: show.title,
      facts: [
        showYears({ year: show.year, endedYear: entry.endedYear }),
        COMMON_COPY.episodes(entry.episodes),
      ].filter(isFact),
      picture: [],
      line,
      play: next ? watchLink({ media: next }) : null,
      details: showEntryPath(entry),
    },
  ]
}

type FromAlbumProps = {
  album: AlbumSummary
  line: string | null
  library: Library
}

// An album's slide: its cover in the fan and washing the ground, its artists as the line, Details to its page.
const fromAlbum = ({ album, line, library }: FromAlbumProps): Featured[] => {
  const picture = { albumId: album.id, coverVersion: album.coverVersion }
  const cover = api.albumCoverUrl({ ...picture, isLarge: true })
  if (!cover) return []
  return [
    {
      key: `album:${album.id}`,
      poster: cover,
      posterSrcSet: api.albumCoverSrcSet(picture),
      shape: HERO_SHAPES[HERO_TYPES.albums],
      backdrop: cover,
      backdropSrcSet: null,
      eyebrow: HOME_COPY.featuredIn(library.name),
      title: album.title,
      facts: [
        album.year === null ? null : String(album.year),
        COMMON_COPY.tracks(album.trackCount),
        formatRuntime(album.duration),
      ].filter(isFact),
      picture: [],
      line,
      play: null,
      details: albumPath(album.id),
    },
  ]
}

type FeaturedFromProps = {
  entry: HeroEntry
  libraries: readonly Library[]
}

// The hero's entry as the slide it is, or nothing when its library is not among `libraries` or its pictures have no address.
const featuredFrom = ({ entry, libraries }: FeaturedFromProps): Featured[] => {
  const library = libraries.find(({ id }) => id === entry.libraryId)
  if (!library) return []
  switch (entry.type) {
    case HERO_TYPES.shows:
      return fromShow({ entry: entry.entry, line: entry.line, library })
    case HERO_TYPES.media:
      return fromMedia({ media: entry.media, line: entry.line, library })
    case HERO_TYPES.albums:
      return fromAlbum({ album: entry.album, line: entry.line, library })
    default: {
      const unknown: never = entry
      return unknown
    }
  }
}

type FeaturedOfProps = {
  hero: Hero
  libraries: readonly Library[]
}

/**
 * What home's hero takes turns with, as the server chose and ordered it: the
 * admin's curation, else each pinned library's newest release. The server holds
 * it to `HERO_COUNT`; this only gives each title its pictures' addresses and
 * its buttons.
 */
export const featuredOf = ({ hero, libraries }: FeaturedOfProps): Featured[] =>
  hero.flatMap((entry) => featuredFrom({ entry, libraries }))
