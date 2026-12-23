import {
  type AlbumSummary,
  HERO_TYPES,
  type Hero,
  type HeroEntry,
  ITEM_IMAGE_KINDS,
  type ItemSummary,
  type Library,
  type MediaItem,
  type ShowEntry,
  artItemIdOf,
  cardTitle,
  formatRuntime,
  plural,
  showYears,
} from '@raven/core'

import {
  CARD_SHAPES,
  CARD_SUBJECTS,
  type CardSubject,
  type Picture,
  type Pictures,
  imageOf,
  pictureAt,
  videoTarget,
} from '@/queries/cards'
import { HOME_HERO_COPY } from '@/queries/copy'
import type { ShowArts } from '@/queries/showArt'
import { ROUTE_TARGETS, type RouteTarget, itemTargetIn } from '@/routes'

// A slide's picture: a film's or show's poster, or an album's square cover.
export type HeroShape = typeof CARD_SHAPES.poster | typeof CARD_SHAPES.square

// One of the titles Home's hero takes turns with, as the web's `Featured`.
export type HeroSlide = {
  key: string
  shape: HeroShape
  // Where it is: "Featured in Movies".
  eyebrow: string
  title: string
  // The release day and the length, or a show's years and episodes.
  facts: string[]
  // Its summary, else its tagline; null when it has neither.
  line: string | null
  // Its title art; null where it has none, it is not read yet, or this device's hero draws none.
  logo: Picture | null
  poster: Picture
  backdrop: Picture
  // What Play starts; null when a show has nothing left to watch.
  play: RouteTarget | null
  details: RouteTarget
  // What a long press on the slide acts on under the thumb: the film, or the show.
  subject: CardSubject
}

type ArtworkOfProps = Pictures & { item: ItemSummary }

// The poster and the backdrop the hero draws; null for an item missing either.
const artworkOf = ({ item, api, headersFor }: ArtworkOfProps) => {
  const poster = pictureAt({
    uri: imageOf({ api, item, kind: ITEM_IMAGE_KINDS.poster }),
    headersFor,
  })
  const backdrop = pictureAt({
    uri: imageOf({ api, item, kind: ITEM_IMAGE_KINDS.backdrop }),
    headersFor,
  })
  return poster === null || backdrop === null ? null : { poster, backdrop }
}

const isFact = (fact: string | null): fact is string => fact !== null && fact !== ''

const playOf = (media: MediaItem): RouteTarget => ({
  kind: ROUTE_TARGETS.play,
  mediaId: media.id,
  at: 0,
})

type Sourced = Pictures & { line: string | null; library: Library; arts: ShowArts }

type FromMediaProps = Sourced & { media: MediaItem }

const fromMedia = ({ media, line, library, arts, ...pictures }: FromMediaProps): HeroSlide[] => {
  const { item } = media
  if (item === null) return []
  const artwork = artworkOf({ item, ...pictures })
  if (artwork === null) return []
  const { title, date } = cardTitle(media)
  return [
    {
      key: `media:${media.id}`,
      shape: CARD_SHAPES.poster,
      ...artwork,
      logo: arts.get(artItemIdOf(item))?.logo ?? null,
      eyebrow: HOME_HERO_COPY.featuredIn(library.name),
      title,
      facts: [date, formatRuntime(media.duration)].filter(isFact),
      line,
      play: playOf(media),
      details: videoTarget({ media, hasPages: true, isOneFile: true }),
      subject: { kind: CARD_SUBJECTS.video, mediaId: media.id },
    },
  ]
}

type FromShowProps = Sourced & { entry: ShowEntry }

const fromShow = ({ entry, line, library, arts, ...pictures }: FromShowProps): HeroSlide[] => {
  const { show, next } = entry
  const artwork = artworkOf({ item: show, ...pictures })
  if (artwork === null) return []
  return [
    {
      key: `show:${show.id}`,
      shape: CARD_SHAPES.poster,
      ...artwork,
      logo: arts.get(show.id)?.logo ?? null,
      eyebrow: HOME_HERO_COPY.featuredIn(library.name),
      title: show.title,
      facts: [
        showYears({ year: show.year, endedYear: entry.endedYear }),
        plural({ n: entry.episodes, ...HOME_HERO_COPY.episodes }),
      ].filter(isFact),
      line,
      play: next === null ? null : playOf(next),
      details: itemTargetIn({ itemId: show.id, libraryId: entry.libraryId }),
      subject: { kind: CARD_SUBJECTS.item, itemId: show.id },
    },
  ]
}

type FromAlbumProps = Omit<Sourced, 'arts'> & { album: AlbumSummary }

// An album: its cover stands in for both pictures, and its line is its artists.
const fromAlbum = ({ album, line, library, api, headersFor }: FromAlbumProps): HeroSlide[] => {
  const cover = pictureAt({
    uri: api.albumCoverUrl({ albumId: album.id, coverVersion: album.coverVersion }),
    headersFor,
  })
  if (cover === null) return []
  return [
    {
      key: `album:${album.id}`,
      shape: CARD_SHAPES.square,
      logo: null,
      poster: cover,
      backdrop: cover,
      eyebrow: HOME_HERO_COPY.featuredIn(library.name),
      title: album.title,
      facts: [
        album.year === null ? null : String(album.year),
        plural({ n: album.trackCount, ...HOME_HERO_COPY.tracks }),
        formatRuntime(album.duration),
      ].filter(isFact),
      line,
      play: null,
      details: { kind: ROUTE_TARGETS.album, albumId: album.id },
      subject: { kind: CARD_SUBJECTS.album, albumId: album.id, isOnAlbum: false },
    },
  ]
}

type SlideFromProps = Pictures & {
  entry: HeroEntry
  libraries: readonly Library[]
  arts: ShowArts
}

const slideFrom = ({ entry, libraries, arts, ...pictures }: SlideFromProps): HeroSlide[] => {
  const library = libraries.find(({ id }) => id === entry.libraryId)
  if (library === undefined) return []
  switch (entry.type) {
    case HERO_TYPES.shows:
      return fromShow({ entry: entry.entry, line: entry.line, library, arts, ...pictures })
    case HERO_TYPES.media:
      return fromMedia({ media: entry.media, line: entry.line, library, arts, ...pictures })
    case HERO_TYPES.albums:
      return fromAlbum({ album: entry.album, line: entry.line, library, ...pictures })
    default: {
      const unknown: never = entry
      return unknown
    }
  }
}

// The film or show whose page names a title's art; none for an album or an unmatched video.
const artIdsIn = (entry: HeroEntry): number[] => {
  switch (entry.type) {
    case HERO_TYPES.shows:
      return [entry.entry.show.id]
    case HERO_TYPES.media:
      return entry.media.item === null ? [] : [artItemIdOf(entry.media.item)]
    case HERO_TYPES.albums:
      return []
    default: {
      const unknown: never = entry
      return unknown
    }
  }
}

/**
 * The films and shows the hero features, whose title art a TV's hero wears, each with the library
 * its slide shows, since a library can choose its own.
 */
export const heroArtLibrariesOf = (hero: Hero): ReadonlyMap<number, number> =>
  new Map(hero.flatMap((entry) => artIdsIn(entry).map((id) => [id, entry.libraryId] as const)))

type HeroSlidesOfProps = Pictures & {
  hero: Hero
  libraries: readonly Library[]
  arts: ShowArts
}

/**
 * What Home's hero takes turns with, in the server's order, as the web's `featuredOf`: a title
 * whose library is not listed, or that lacks a poster or a backdrop, is left out.
 */
export const heroSlidesOf = ({
  hero,
  libraries,
  arts,
  ...pictures
}: HeroSlidesOfProps): HeroSlide[] =>
  hero.flatMap((entry) => slideFrom({ entry, libraries, arts, ...pictures }))
