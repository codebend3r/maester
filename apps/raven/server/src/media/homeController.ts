import {
  Controller,
  Get,
  Req,
  Inject,
  NotFoundException,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common'
import {
  type AlbumShelf,
  HOME_SHELF_TYPES,
  type Hero,
  type Home,
  type HomeSearch,
  type HomeShelf,
  type HomeRow,
  HOME_ROW_TYPES,
  MEDIA_SORTS,
  type MediaSort,
  SORT_DIRECTIONS,
  MUSIC_SORTS,
  type MusicSort,
  type PosterEntry,
  DEFAULT_SHELF_ORDER,
  SHELF_ORDERS,
  SHELF_ORDER_PARAM,
  type ShelfOrder,
  isShelfOrder,
  isString,
  listsShows,
  isMusicLibrary,
} from '@raven/core'
import type { FastifyRequest } from 'fastify'
import { HeroSelection } from '@/hero/heroSelection'
import { type LibraryRecord, LibrariesRepository } from '@/libraries/librariesRepository'
import { PrivateBy } from '@/lock/lockGuard'
import { LockService, PRIVACIES, type Viewer } from '@/lock/lockService'
import { MediaRepository } from '@/media/mediaRepository'
import { MusicRepository } from '@/music/musicRepository'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { QUERY_PARAMS } from '@/queryValues'
import { ROUTE_PARAMS } from '@/requestParts'
import { ViewingAccount } from '@/media/viewingAccountParam'

// How many of a library's newest arrivals or releases its shelf on the home page holds.
const SHELF_SIZE = 50

// How a library's videos and shows are sorted for each shelf order.
const SHELF_MEDIA_SORTS = {
  [SHELF_ORDERS.added]: MEDIA_SORTS.added,
  [SHELF_ORDERS.released]: MEDIA_SORTS.yearNew,
} as const satisfies Record<ShelfOrder, MediaSort>

// How a music library's albums are sorted for each shelf order, the newest first.
const SHELF_ALBUM_SORTS = {
  [SHELF_ORDERS.added]: MUSIC_SORTS.added,
  [SHELF_ORDERS.released]: MUSIC_SORTS.release,
} as const satisfies Record<ShelfOrder, MusicSort>

// The shelf order `?order=` names; anything else, or nothing, is the default.
const shelfOrderFrom = (order: unknown): ShelfOrder =>
  isShelfOrder(order) ? order : DEFAULT_SHELF_ORDER

// How many of a library's matches a search from home shows; the library's own search lists them all.
const SEARCH_SHELF_SIZE = 16

type HomeControllerShelfProps = {
  library: LibraryRecord
  search: string
  sort: MediaSort
  limit: number
  account: AccountKey
}

type HomeControllerInProgressProps = { libraries: LibraryRecord[]; account: AccountKey }

type HomeControllerAlbumShelfProps = { library: LibraryRecord; order: unknown; account: AccountKey }

type HomeControllerHomeLibraryProps = { id: number; request: FastifyRequest }

// The home page cuts across libraries, as favourites do, so it hangs off its own root.
@Controller('api/home')
export class HomeController {
  constructor(
    @Inject(LibrariesRepository) private readonly libraries: LibrariesRepository,
    @Inject(MediaRepository) private readonly media: MediaRepository,
    @Inject(MusicRepository) private readonly music: MusicRepository,
    @Inject(LockService) private readonly lock: LockService,
    @Inject(HeroSelection) private readonly hero: HeroSelection,
  ) {}

  // A library's row: its shows for a TV shows library, its videos for any other.
  private shelf({
    library: { id, settings },
    search,
    sort,
    limit,
    account,
  }: HomeControllerShelfProps): HomeShelf {
    const listing = { libraryId: id, search, sort, limit, account }
    return listsShows(settings.kind)
      ? { libraryId: id, type: 'shows', shows: this.media.listShows(listing) }
      : { libraryId: id, type: 'media', media: this.media.list(listing) }
  }

  /**
   * The libraries home shows `viewer`, as the side menu orders them. A locked
   * library is never one, for anyone, even once the PIN has opened it.
   */
  private onHome(viewer: Viewer): LibraryRecord[] {
    return this.libraries
      .list()
      .filter((library) => !library.settings.locked && viewer.seesLibrary(library.id))
  }

  // Every video in progress on `libraries`, the most recently watched first, each with its poster.
  private inProgressOn({ libraries, account }: HomeControllerInProgressProps): PosterEntry[] {
    const shown = new Set(libraries.map(({ id }) => id))
    return this.media.withPosters(
      this.media.listInProgress({ account }).filter(({ libraryId }) => shown.has(libraryId)),
    )
  }

  // A music library's newest albums or newest releases, as its shelf on home holds them.
  private albumShelf({ library, order, account }: HomeControllerAlbumShelfProps): AlbumShelf {
    return {
      libraryId: library.id,
      albums: this.music.listAlbums({
        libraryId: library.id,
        search: '',
        sort: SHELF_ALBUM_SORTS[shelfOrderFrom(order)],
        order: SORT_DIRECTIONS.descending,
        account,
        limit: SHELF_SIZE,
      }),
    }
  }

  // The library `id` when home shows it to the viewer of `request`, else a 404, a locked one included.
  private homeLibrary({ id, request }: HomeControllerHomeLibraryProps): LibraryRecord {
    const library = this.onHome(this.lock.viewer({ request })).find((shown) => shown.id === id)
    if (library === undefined) throw new NotFoundException(`No library ${id} on home`)
    return library
  }

  /**
   * Every video in progress with the poster its card shows, then each library's newest
   * arrivals, or its newest releases for `?order=released`.
   */
  @Get()
  home(
    @Req() request: FastifyRequest,
    @Query(SHELF_ORDER_PARAM) order: unknown,
    @ViewingAccount() account: AccountKey,
  ): Home {
    const libraries = this.onHome(this.lock.viewer({ request }))
    return {
      inProgress: this.inProgressOn({ libraries, account }),
      shelves: libraries.map((library) =>
        this.shelf({
          library,
          search: '',
          sort: SHELF_MEDIA_SORTS[shelfOrderFrom(order)],
          limit: SHELF_SIZE,
          account,
        }),
      ),
    }
  }

  /**
   * A shelf of albums for each music library, the one added last first, or the newest release
   * first for `?order=released`, read apart from the shelves.
   */
  @Get('albums')
  albums(
    @Req() request: FastifyRequest,
    @Query(SHELF_ORDER_PARAM) order: unknown,
    @ViewingAccount() account: AccountKey,
  ): AlbumShelf[] {
    return this.onHome(this.lock.viewer({ request }))
      .filter((library) => isMusicLibrary(library))
      .map((library) => this.albumShelf({ library, order, account }))
  }

  /**
   * Every video in progress with the poster its card shows, read apart from the shelves so a
   * page asks for each part only as it comes into view.
   */
  @Get('in-progress')
  inProgress(@Req() request: FastifyRequest, @ViewingAccount() account: AccountKey): PosterEntry[] {
    return this.inProgressOn({ libraries: this.onHome(this.lock.viewer({ request })), account })
  }

  /**
   * One library's row on home: a music library's newest albums, any other library's newest
   * arrivals, or the newest releases of either for `?order=released`.
   */
  @Get('rows/:id')
  @PrivateBy(PRIVACIES.library)
  row(
    @Req() request: FastifyRequest,
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Query(SHELF_ORDER_PARAM) order: unknown,
    @ViewingAccount() account: AccountKey,
  ): HomeRow {
    const library = this.homeLibrary({ id, request })
    if (isMusicLibrary(library)) {
      const { albums } = this.albumShelf({ library, order, account })
      return { libraryId: id, type: HOME_ROW_TYPES.albums, albums }
    }
    return this.shelf({
      library,
      search: '',
      sort: SHELF_MEDIA_SORTS[shelfOrderFrom(order)],
      limit: SHELF_SIZE,
      account,
    })
  }

  /**
   * The titles home's hero takes turns with, read apart from the shelves so
   * neither waits for the other; libraries still locked stay out.
   */
  @Get('hero')
  heroEntries(@Req() request: FastifyRequest, @ViewingAccount() account: AccountKey): Hero {
    return this.hero.entries({
      viewer: this.lock.viewer({ request }),
      account,
    })
  }

  /**
   * What `?q=` finds in every library, by title: a row for
   * each library holding a match, and nothing for a blank search. Locked
   * libraries stay out, whether or not the PIN is entered.
   */
  @Get('search')
  search(
    @Query(QUERY_PARAMS.search) q: unknown,
    @ViewingAccount() account: AccountKey,
  ): HomeSearch {
    const search = isString(q) ? q.trim() : ''
    if (!search) return []
    return this.libraries
      .list()
      .filter((library) => !library.settings.locked)
      .map((library) =>
        this.shelf({ library, search, sort: MEDIA_SORTS.title, limit: SEARCH_SHELF_SIZE, account }),
      )
      .filter(
        (shelf) => (shelf.type === HOME_SHELF_TYPES.shows ? shelf.shows : shelf.media).length > 0,
      )
  }
}
