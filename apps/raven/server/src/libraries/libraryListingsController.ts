import {
  Controller,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  Query,
  type StreamableFile,
} from '@nestjs/common'
import {
  type HistoryEntry,
  type ItemSummary,
  type LibraryCounts,
  type ListingFacets,
  type ListingIndex,
  type MediaListParams,
  type MediaPage,
  type PosterEntry,
  type Saga,
  type SeasonPage,
  type ShowListingIndex,
  type ShowPage,
  type UnmatchedFile,
  isRecord,
  listingPageQuery,
  listsAlbums,
  listsShows,
  matchTypeFor,
  mediaListQuery,
} from '@raven/core'
import type { LibraryRecord } from '@/libraries/librariesRepository'
import { LibraryById } from '@/libraries/libraryById'
import { LibraryViews, isMovieLibrary } from '@/libraries/libraryViews'
import { PrivateBy } from '@/lock/lockGuard'
import { HiddenLibraries } from '@/lock/hiddenLibrariesParam'
import { PRIVACIES } from '@/lock/lockService'
import { DolbyVisionTitles } from '@/media/dolbyVisionTitles'
import { withShowPosters } from '@/media/historyPosters'
import { ListingFilterer } from '@/media/listingFilterer'
import { ListingPages } from '@/media/listingPages'
import { MediaRepository } from '@/media/mediaRepository'
import { MovieSplits } from '@/media/movieSplits'
import { TitleFavourites } from '@/media/titleFavourites'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { ViewingAccount } from '@/media/viewingAccountParam'
import { ViewingRepository } from '@/media/viewingRepository'
import { MetadataRepository } from '@/metadata/metadataRepository'
import { MetadataService } from '@/metadata/metadataService'
import { MusicMatchStore } from '@/music/musicMatchStore'
import { MusicRepository } from '@/music/musicRepository'
import { QUERY_FLAGS, QUERY_PARAMS, pageLimit } from '@/queryValues'
import { ROUTE_PARAMS } from '@/requestParts'
import { LIBRARY_ROUTES } from '@/libraries/libraryRoutes'
import { WholeListings } from '@/libraries/wholeListings'
import { StudioListings } from '@/studios/studioListings'

// A listing's search, sort and seed, read as the client's `mediaListQuery.encode` wrote them.
const listParams = (query: unknown): MediaListParams =>
  mediaListQuery.decode(isRecord(query) ? query : {})

// A page of a listing: `listParams`, and where the page starts and how many it holds, held to `LISTING_PAGE`.
const pageParams = (query: unknown) => listingPageQuery.decode(isRecord(query) ? query : {})

// How many history entries a request gets unless it asks, and the most it may ask for.
const HISTORY_LIMIT = { fallback: 100, most: 500 } as const

// What each library holds for the caller: its videos, shows, history, favourites, sagas and unmatched files.
@Controller(LIBRARY_ROUTES)
@PrivateBy(PRIVACIES.library)
export class LibraryListingsController {
  constructor(
    @Inject(LibraryViews) private readonly views: LibraryViews,
    @Inject(MediaRepository) private readonly media: MediaRepository,
    @Inject(MovieSplits) private readonly splits: MovieSplits,
    @Inject(DolbyVisionTitles) private readonly dolbyVision: DolbyVisionTitles,
    @Inject(ViewingRepository) private readonly viewing: ViewingRepository,
    @Inject(MetadataService) private readonly metadata: MetadataService,
    @Inject(MetadataRepository) private readonly items: MetadataRepository,
    @Inject(TitleFavourites) private readonly titles: TitleFavourites,
    @Inject(MusicRepository) private readonly music: MusicRepository,
    @Inject(MusicMatchStore) private readonly matches: MusicMatchStore,
    @Inject(ListingPages) private readonly pages: ListingPages,
    @Inject(StudioListings) private readonly studios: StudioListings,
    @Inject(WholeListings) private readonly whole: WholeListings,
    @Inject(ListingFilterer) private readonly filterer: ListingFilterer,
  ) {}

  // The library's played videos, last played first; `watched=true` keeps the ones watched.
  @Get(':id/history')
  history(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @ViewingAccount() account: AccountKey,
    @Query(QUERY_PARAMS.limit) limit: unknown,
    @Query(QUERY_PARAMS.watched) watched: unknown,
  ): HistoryEntry[] {
    const entries = this.viewing.history({
      libraryId: library.id,
      limit: pageLimit({ asked: limit, ...HISTORY_LIMIT }),
      watchedOnly: watched === QUERY_FLAGS.true,
      account,
    })
    return withShowPosters({ entries, libraryId: library.id, metadata: this.items })
  }

  // A TV shows library as its shows, with the files no show was found for after: a `ShowListing`.
  @Get(':id/shows')
  listShows(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @Query() query: unknown,
    @ViewingAccount() account: AccountKey,
  ): StreamableFile {
    return this.whole.showList({ libraryId: library.id, ...listParams(query), account })
  }

  // Every video of the library: a list of `MediaItem`.
  @Get(':id/media')
  listMedia(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @Query() query: unknown,
    @ViewingAccount() account: AccountKey,
  ): StreamableFile {
    return this.whole.mediaList({ libraryId: library.id, ...listParams(query), account })
  }

  // A page of its videos, as `/media` lists them, with how many the whole listing holds.
  @Get(':id/media/page')
  listMediaPage(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @Query() query: unknown,
    @ViewingAccount() account: AccountKey,
  ): MediaPage {
    return this.pages.mediaPage({ libraryId: library.id, ...pageParams(query), account })
  }

  // How many videos `/media` lists and its jump strip, each mark with where its first card is.
  @Get(':id/media/index')
  mediaIndex(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @Query() query: unknown,
    @ViewingAccount() account: AccountKey,
  ): ListingIndex {
    return this.pages.mediaIndex({
      libraryId: library.id,
      ...listParams(query),
      source: library.settings.ratingsSource,
      account,
    })
  }

  // What its listing can be filtered by, and how many titles each value would list under the rest picked.
  @Get(':id/filters')
  filters(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @Query() query: unknown,
    @ViewingAccount() account: AccountKey,
  ): ListingFacets {
    const { search, filters = {} } = listParams(query)
    return this.filterer.facets({
      libraryId: library.id,
      isShows: listsShows(library.settings.kind),
      search,
      filters,
      source: library.settings.ratingsSource,
      account,
    })
  }

  // A page of a TV library's shows, as `/shows` lists them, with how many the whole listing holds.
  @Get(':id/shows/page')
  listShowPage(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @Query() query: unknown,
    @ViewingAccount() account: AccountKey,
  ): ShowPage {
    return this.pages.showPage({ libraryId: library.id, ...pageParams(query), account })
  }

  // A page of a TV library's seasons, its shows as `/shows` lists them, with how many there are in all.
  @Get(':id/seasons/page')
  listSeasonPage(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @Query() query: unknown,
    @ViewingAccount() account: AccountKey,
  ): SeasonPage {
    return this.pages.seasonPage({ libraryId: library.id, ...pageParams(query), account })
  }

  // How many shows `/shows` lists, the files no show was found for, and the jump strip over both.
  @Get(':id/shows/index')
  showIndex(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @Query() query: unknown,
    @ViewingAccount() account: AccountKey,
  ): ShowListingIndex {
    return this.pages.showIndex({
      libraryId: library.id,
      ...listParams(query),
      source: library.settings.ratingsSource,
      account,
    })
  }

  /**
   * How much each of its tabs holds for the caller, but All and Not matched,
   * which the library counts, and a music library's Playlists, which are the
   * account's across every library. Each is counted without reading the listing.
   */
  @Get(':id/counts')
  counts(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @ViewingAccount() account: AccountKey,
    @HiddenLibraries() hidden: readonly number[],
  ): LibraryCounts {
    const libraryId = library.id
    const isMovies = isMovieLibrary(library)
    return {
      inProgress: this.media.countInProgress({ libraryId, account }),
      favourites:
        this.media.countFavourites({ libraryId, account, hidden }) +
        this.titles.count({ account, libraryId, hidden }),
      sagas: isMovies ? this.media.countSagas(libraryId) : 0,
      duplicates: isMovies ? this.splits.count(libraryId) : 0,
      finished: this.viewing.finishedCount({ libraryId, account }),
      dolbyVision: this.dolbyVision.count(libraryId),
      studios: this.studios.count([libraryId]),
      ...(listsShows(library.settings.kind) && {
        shows: this.pages.countShows(libraryId),
      }),
      ...(listsAlbums(library.settings.kind) && {
        albums: this.music.countAlbums(libraryId),
        artists: this.music.countArtists(libraryId),
        unmatchedAlbums: this.matches.unmatchedCount(libraryId),
      }),
    }
  }

  // Its videos with a saved spot, the most recently watched first, each with its card's poster.
  @Get(':id/in-progress')
  listInProgress(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @ViewingAccount() account: AccountKey,
  ): PosterEntry[] {
    return this.media.withPosters(this.media.listInProgress({ libraryId: library.id, account }))
  }

  // Its favourites, most recently marked first, each with its card's poster.
  @Get(':id/favourites')
  listFavourites(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @ViewingAccount() account: AccountKey,
    @HiddenLibraries() hidden: readonly number[],
  ): PosterEntry[] {
    return this.media.withPosters(
      this.media.listFavourites({ libraryId: library.id, account, hidden }),
    )
  }

  // Its favourite shows and seasons, most recently marked first.
  @Get(':id/favourites/titles')
  listFavouriteTitles(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @ViewingAccount() account: AccountKey,
    @HiddenLibraries() hidden: readonly number[],
  ): ItemSummary[] {
    return this.titles.list({ account, libraryId: library.id, hidden })
  }

  @Get(':id/sagas')
  listSagas(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @ViewingAccount() account: AccountKey,
  ): Saga[] {
    return this.views.sagasOf({ record: library, account })
  }

  // Its files no movie or show was found for, or still waiting for matching, by title, each with the AI lookup's suggestion.
  @Get(':id/unmatched')
  listUnmatched(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @ViewingAccount() account: AccountKey,
  ): UnmatchedFile[] {
    const type = matchTypeFor(library.settings.kind)
    if (type == null) return []
    return this.metadata.withSuggestions({
      libraryId: library.id,
      type,
      files: this.media.listUnmatched({ libraryId: library.id, account }),
    })
  }
}
