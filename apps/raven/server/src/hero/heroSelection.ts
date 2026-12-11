import { Inject, Injectable } from '@nestjs/common'
import {
  type AlbumSummary,
  HERO_PICK_KINDS,
  HERO_TYPES,
  type Hero,
  type HeroCuration,
  type HeroEntry,
  type HeroPick,
  ITEM_TYPES,
  type ItemSummary,
  MEDIA_SORTS,
  MUSIC_SORTS,
  SORT_DIRECTIONS,
  type Resolution,
  artistNames,
  heroQualityFile,
  isMusicLibrary,
  isSameVersion,
  isSamePick,
  listsShows,
  resolutionLabel,
} from '@raven/core'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { HeroRepository } from '@/hero/heroRepository'
import { type LibraryRecord, LibrariesRepository } from '@/libraries/librariesRepository'
import type { Viewer } from '@/lock/lockService'
import { MediaRepository } from '@/media/mediaRepository'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { MetadataRepository } from '@/metadata/metadataRepository'
import { MusicRepository } from '@/music/musicRepository'

/**
 * How many times the hero's size a library's newest releases are read for,
 * since a title with no poster or no backdrop is passed over.
 */
const POOL_FACTOR = 2

// How many of each library's matches a search for titles to add answers.
const SEARCH_SIZE = 12

// A title the hero could show, the pick it stands for, and its entry.
type Candidate = { pick: HeroPick; entry: HeroEntry }

// `candidates` with a title held by several libraries kept in the first only.
const distinct = (candidates: readonly Candidate[]): Candidate[] =>
  candidates.filter(
    ({ pick }, index) =>
      candidates.findIndex((other) => isSamePick({ a: other.pick, b: pick })) === index,
  )

// The quality an entry shows, as `heroQualityFile`'s resolution; none for an album, or before that file is probed.
const qualityOf = (entry: HeroEntry): Resolution | null => {
  const file = heroQualityFile(entry)
  return file ? resolutionLabel(file) : null
}

type SameQualityProps = { a: HeroEntry; b: HeroEntry }

/**
 * Whether two entries of one title are the same choice to the admin: the
 * same quality, or, where a show's is unknown, the same library.
 */
const isSameQuality = ({ a, b }: SameQualityProps): boolean => {
  const quality = qualityOf(a)
  if (quality !== qualityOf(b)) return false
  return quality !== null || a.type !== HERO_TYPES.shows || a.libraryId === b.libraryId
}

// `candidates` with each title kept once for each quality it comes in, the first of each.
const aQuality = (candidates: readonly Candidate[]): Candidate[] =>
  candidates.filter(
    ({ pick, entry }, index) =>
      candidates.findIndex(
        (other) =>
          isSamePick({ a: other.pick, b: pick }) && isSameQuality({ a: other.entry, b: entry }),
      ) === index,
  )

const hasArtwork = (item: ItemSummary | null): item is ItemSummary =>
  item != null && item.posterVersion != null && item.backdropVersion != null

const hasCover = (album: AlbumSummary): boolean => album.coverVersion != null

// A year standing alone in a search, bare or in brackets: "odyssey 2026", "the matrix (1999)".
const SEARCH_YEAR = /(?:^|\s)\(?(?<year>(?:18|19|20)\d{2})\)?(?=\s|$)/

// A search's words to match a title by, and the year it names, if any.
type SearchTerms = { words: string; year: string | null }

/**
 * `search` with a year standing alone taken out, so "odyssey 2026" looks
 * for "odyssey" and keeps what is from 2026. A search that is only a year
 * stays a title search, since "1917" is a film.
 */
const termsOf = (search: string): SearchTerms => {
  const year = SEARCH_YEAR.exec(search)?.groups?.year
  const words = search.replace(SEARCH_YEAR, ' ').trim()
  return year === undefined || words === '' ? { words: search, year: null } : { words, year }
}

// The title and release year an entry shows.
type EntryFacts = { title: string; year: number | null }

const factsOf = (entry: HeroEntry): EntryFacts => {
  switch (entry.type) {
    case HERO_TYPES.shows:
      return { title: entry.entry.show.title, year: entry.entry.show.year }
    case HERO_TYPES.media:
      return {
        title: entry.media.item?.title ?? entry.media.title,
        year: entry.media.item?.year ?? null,
      }
    case HERO_TYPES.albums:
      return { title: entry.album.title, year: entry.album.year }
    default: {
      const unhandled: never = entry
      throw new Error(`Unknown hero entry: ${JSON.stringify(unhandled)}`)
    }
  }
}

type FromYearProps = { candidate: Candidate; year: string | null }

/**
 * Whether `candidate` is from the year a search named: released then, or
 * named for it, since "blade runner 2049" came out in 2017.
 */
const isFromYear = ({ candidate, year }: FromYearProps): boolean => {
  if (year === null) return true
  const facts = factsOf(candidate.entry)
  return String(facts.year) === year || facts.title.includes(year)
}

type HeroSelectionItemsProps = {
  library: LibraryRecord
  itemIds: readonly number[]
  account: AccountKey
}

type HeroSelectionAlbumsProps = {
  library: LibraryRecord
  albums: readonly AlbumSummary[]
}

type HeroSelectionLibraryProps = { library: LibraryRecord; account: AccountKey }

type HeroSelectionSearchInProps = HeroSelectionLibraryProps & { search: string }

type HeroSelectionCallerProps = { viewer: Viewer; account: AccountKey }

type HeroSelectionPicksProps = HeroSelectionCallerProps & { picks: readonly HeroPick[] }

type HeroSelectionSearchProps = HeroSelectionCallerProps & { search: string }

/**
 * What home's hero shows, from the libraries the caller may see that are not
 * left out of it, and never from a locked one. The admin's curation, exactly
 * and in its order, when there is one; else each library's most recently
 * released title (a movie, a show or an album), then each one's second, and
 * so on. At most `HERO_COUNT`, and only titles with the pictures the hero
 * lays out: a poster and a backdrop, or an album's cover.
 */
@Injectable()
export class HeroSelection {
  constructor(
    @Inject(SERVER_CONFIG) private readonly config: ServerConfig,
    @Inject(HeroRepository) private readonly curation: HeroRepository,
    @Inject(LibrariesRepository) private readonly libraries: LibrariesRepository,
    @Inject(MediaRepository) private readonly media: MediaRepository,
    @Inject(MusicRepository) private readonly music: MusicRepository,
    @Inject(MetadataRepository) private readonly metadata: MetadataRepository,
  ) {}

  // How many titles the hero holds at most.
  get limit(): number {
    return this.config.heroCount
  }

  /**
   * The libraries the hero draws on for this caller: included, and
   * seen. A locked library is never one, for anyone, unlocked or not, so
   * nothing of it can reach the hero.
   */
  private heroLibrariesFor(viewer: Viewer): LibraryRecord[] {
    return this.libraries
      .list()
      .filter(({ id, settings }) => settings.inHero && !settings.locked && viewer.seesLibrary(id))
  }

  // The shows among `itemIds` that `library` lists and that have the hero's pictures, in the order given.
  private showCandidates({ library, itemIds, account }: HeroSelectionItemsProps): Candidate[] {
    const entries = new Map(
      this.media
        .listShows({ libraryId: library.id, showIds: itemIds, account })
        .filter(({ show }) => hasArtwork(show))
        .map((entry) => [entry.show.id, entry]),
    )
    return itemIds.flatMap((id): Candidate[] => {
      const entry = entries.get(id)
      return entry
        ? [
            {
              pick: { kind: HERO_PICK_KINDS.item, id, libraryId: library.id },
              entry: { libraryId: library.id, type: HERO_TYPES.shows, entry, line: null },
            },
          ]
        : []
    })
  }

  // Every file `library` holds of each of `itemIds` that has the hero's pictures, a movie's best file first.
  private fileCandidates({ library, itemIds, account }: HeroSelectionItemsProps): Candidate[] {
    const files = this.media.forItems({ itemIds, account })
    return itemIds.flatMap((id) =>
      (files.get(id) ?? [])
        .filter((media) => media.libraryId === library.id && hasArtwork(media.item))
        .map((media): Candidate => ({
          pick: { kind: HERO_PICK_KINDS.item, id, mediaId: media.id },
          entry: { libraryId: library.id, type: HERO_TYPES.media, media, line: null },
        })),
    )
  }

  /**
   * The movies or shows among `itemIds` that `library` holds and the hero can
   * lay out, in the order given: a show once, a movie once for each file of it.
   */
  private versions(props: HeroSelectionItemsProps): Candidate[] {
    const { library, itemIds } = props
    if (itemIds.length === 0 || isMusicLibrary(library)) return []
    return listsShows(library.settings.kind)
      ? this.showCandidates(props)
      : this.fileCandidates(props)
  }

  // As `versions`, each title once: a movie as `library`'s best file of it.
  private items(props: HeroSelectionItemsProps): Candidate[] {
    return distinct(this.versions(props))
  }

  // The albums among `albums` that `library` holds and that have a cover, in the order given.
  private albums({ library, albums }: HeroSelectionAlbumsProps): Candidate[] {
    if (!isMusicLibrary(library)) return []
    return albums
      .filter((album) => album.libraryId === library.id && hasCover(album))
      .map((album) => ({
        pick: { kind: HERO_PICK_KINDS.album, id: album.id },
        entry: {
          libraryId: library.id,
          type: HERO_TYPES.albums,
          album,
          line: artistNames(album),
        },
      }))
  }

  // `library`'s most recently released titles, newest first.
  private newestIn({ library, account }: HeroSelectionLibraryProps): Candidate[] {
    const pool = this.limit * POOL_FACTOR
    if (isMusicLibrary(library)) {
      const albums = this.music.listAlbums({
        libraryId: library.id,
        search: '',
        sort: MUSIC_SORTS.release,
        order: SORT_DIRECTIONS.descending,
        account,
        limit: pool,
      })
      return this.albums({ library, albums })
    }
    const type = listsShows(library.settings.kind) ? ITEM_TYPES.show : ITEM_TYPES.movie
    const itemIds = this.media.newestReleased({ libraryId: library.id, type, limit: pool })
    return this.items({ library, itemIds, account })
  }

  /**
   * The titles `search` finds in `library` that the hero can lay out, by
   * title, a year in it kept to that year: `SEARCH_SIZE` titles at most, a
   * movie once for each quality `library` holds it in.
   */
  private searchIn({ library, search, account }: HeroSelectionSearchInProps): Candidate[] {
    const { words, year } = termsOf(search)
    const matches = this.matchesIn({ library, search: words, account }).filter((candidate) =>
      isFromYear({ candidate, year }),
    )
    const titles = distinct(matches).slice(0, SEARCH_SIZE)
    return matches.filter(({ pick }) =>
      titles.some((title) => isSamePick({ a: title.pick, b: pick })),
    )
  }

  // Every title whose name holds `search` in `library` that the hero can lay out, by title, in each of its qualities.
  private matchesIn({ library, search, account }: HeroSelectionSearchInProps): Candidate[] {
    const { id: libraryId, settings } = library
    if (isMusicLibrary(library)) {
      const albums = this.music.listAlbums({
        libraryId,
        search,
        sort: MUSIC_SORTS.title,
        order: SORT_DIRECTIONS.ascending,
        account,
      })
      return this.albums({ library, albums })
    }
    const listing = { libraryId, search, sort: MEDIA_SORTS.title, account }
    const itemIds = listsShows(settings.kind)
      ? this.media.listShows(listing).map(({ show }) => show.id)
      : this.media.list(listing).flatMap(({ item }) => (item ? [item.id] : []))
    return aQuality(this.versions({ library, itemIds: [...new Set(itemIds)], account }))
  }

  /**
   * The picks among `picks` the caller's hero libraries hold and the hero can
   * lay out, in their order. A movie picked by a file shows that file, and a
   * show picked by a library that library's; one picked by neither, or by
   * what is gone, shows its best in the first library holding it, and is a
   * pick of neither from then on.
   */
  private resolve({ picks, viewer, account }: HeroSelectionPicksProps): Candidate[] {
    if (picks.length === 0) return []
    const itemIds = picks.filter(({ kind }) => kind === HERO_PICK_KINDS.item).map(({ id }) => id)
    const albumIds = picks.filter(({ kind }) => kind === HERO_PICK_KINDS.album).map(({ id }) => id)
    const albums = albumIds.length === 0 ? [] : this.music.albumsInOrder({ ids: albumIds, account })
    const found = this.heroLibrariesFor(viewer).flatMap((library) => [
      ...this.versions({ library, itemIds, account }),
      ...this.albums({ library, albums }),
    ])
    return picks.flatMap((pick): Candidate[] => {
      const held = found.filter((candidate) => isSamePick({ a: candidate.pick, b: pick }))
      const chosen = held.find((candidate) => isSameVersion({ a: candidate.pick, b: pick }))
      if (chosen) return [chosen]
      return held
        .slice(0, 1)
        .map(({ entry }) => ({ pick: { kind: pick.kind, id: pick.id }, entry }))
    })
  }

  // Each hero library's newest releases, a round at a time.
  private defaults({ viewer, account }: HeroSelectionCallerProps): Candidate[] {
    const lists = this.heroLibrariesFor(viewer).map((library) =>
      this.newestIn({ library, account }),
    )
    const depth = Math.max(0, ...lists.map((list) => list.length))
    const rounds = Array.from({ length: depth }, (_, round) =>
      lists.flatMap((list) => list.slice(round, round + 1)),
    )
    return distinct(rounds.flat())
  }

  private withLines(candidates: readonly Candidate[]): Hero {
    const itemIds = candidates.flatMap(({ pick }) =>
      pick.kind === HERO_PICK_KINDS.item ? [pick.id] : [],
    )
    const blurbs = this.metadata.blurbs(itemIds)
    return candidates.map(({ pick, entry }) =>
      pick.kind === HERO_PICK_KINDS.item ? { ...entry, line: blurbs.get(pick.id) ?? null } : entry,
    )
  }

  // The lineup and whether it is the admin's: the curation when there is one, else the defaults.
  curationFor({ viewer, account }: HeroSelectionCallerProps): HeroCuration {
    const picks = this.curation.picks()
    const isCurated = picks.length > 0
    const chosen = isCurated
      ? this.resolve({ picks, viewer, account })
      : this.defaults({ viewer, account })
    return { isCurated, entries: this.withLines(chosen.slice(0, this.limit)), limit: this.limit }
  }

  entries(caller: HeroSelectionCallerProps): Hero {
    return this.curationFor(caller).entries
  }

  // The picks among `picks` the hero can lay out, in their order and each once, so only those are kept.
  picksToKeep({ picks, viewer, account }: HeroSelectionPicksProps): HeroPick[] {
    return distinct(this.resolve({ picks, viewer, account })).map(({ pick }) => pick)
  }

  /**
   * What `search` finds across the hero libraries for the admin to add, a
   * library at a time: a movie or a show held in more than one quality once
   * for each, so the admin chooses which to showcase.
   */
  search({ search, viewer, account }: HeroSelectionSearchProps): Hero {
    if (search === '') return []
    return aQuality(
      this.heroLibrariesFor(viewer).flatMap((library) =>
        this.searchIn({ library, search, account }),
      ),
    ).map(({ entry }) => entry)
  }
}
