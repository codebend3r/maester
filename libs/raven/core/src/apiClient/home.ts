import type { Transport } from '@/apiClient/transport'
import { ROUTES } from '@/routes'
import {
  type AlbumShelf,
  type HomeRow,
  type Hero,
  type HeroCuration,
  type HeroCurationChange,
  type Home,
  type HomeSearch,
  type ItemSummary,
  type PosterEntry,
  SHELF_ORDER_PARAM,
  type ShelfOrder,
  type Upcoming,
  type UpcomingPage,
  type UpcomingSearch,
  type UpcomingShelf,
  UPCOMING_PARAMS,
  UPCOMING_SEARCH_PARAM,
} from '@/contract'
import { HOME_SEARCH_PARAM } from '@/search'

type UpcomingShelfQuery = {
  shelf: UpcomingShelf
  // The cursor the page before answered as `next`; null for the first page.
  after: string | null
}

type ShelfOrderQuery = {
  // The order the library shelves come in; the server's newest arrivals when left out.
  order?: ShelfOrder
}

type LibraryShelfQuery = ShelfOrderQuery & { libraryId: number }

const shelfOrderQueryOf = ({ order }: ShelfOrderQuery): Record<string, string> =>
  order === undefined ? {} : { [SHELF_ORDER_PARAM]: order }

// The home page: what is in progress, each library's shelf, the hero, and the favourites across every library.
export const homeCalls = ({ ask }: Transport) => ({
  // Every video in progress, then each library's shelf in `order`; libraries still locked stay out.
  getHome: (query: ShelfOrderQuery = {}): Promise<Home> =>
    ask({ route: ROUTES.getHome, query: shelfOrderQueryOf(query) }),

  // Every video in progress with its poster, the most recently watched first; libraries still locked stay out.
  getHomeInProgress: (): Promise<PosterEntry[]> => ask({ route: ROUTES.getHomeInProgress }),

  // One library's row on home in `order`, read on its own so a page asks only for the rows in view.
  getHomeRow: ({ libraryId, ...query }: LibraryShelfQuery): Promise<HomeRow> =>
    ask({
      route: ROUTES.getHomeRow,
      params: { id: libraryId },
      query: shelfOrderQueryOf(query),
    }),

  // What `query` finds in every library, a row for each holding a match; libraries still locked stay out.
  searchHome: (query: string): Promise<HomeSearch> =>
    ask({ route: ROUTES.searchHome, query: { [HOME_SEARCH_PARAM]: query.trim() } }),

  // The titles home's hero takes turns with, each with the line it reads; libraries still locked stay out.
  getHero: (): Promise<Hero> => ask({ route: ROUTES.getHero }),

  // A shelf of albums for each music library in `order`; libraries still locked stay out.
  getHomeAlbums: (query: ShelfOrderQuery = {}): Promise<AlbumShelf[]> =>
    ask({ route: ROUTES.getHomeAlbums, query: shelfOrderQueryOf(query) }),

  // The hero's lineup as the admin edits it: the curation, else the default lineup.
  getHeroCuration: (): Promise<HeroCuration> => ask({ route: ROUTES.getHeroCuration }),

  // Replaces the curation with `picks`, in order; none goes back to the default lineup.
  setHeroCuration: ({ picks }: HeroCurationChange): Promise<HeroCuration> =>
    ask({ route: ROUTES.setHeroCuration, body: { picks } satisfies HeroCurationChange }),

  // The movies, shows and albums `query` finds that the hero can lay out, for the admin to add.
  searchHeroCandidates: (query: string): Promise<Hero> =>
    ask({ route: ROUTES.searchHeroCandidates, query: { [HOME_SEARCH_PARAM]: query.trim() } }),

  // The movies, shows and documentaries TMDB says are still to come, the most popular first.
  getUpcoming: (): Promise<Upcoming> => ask({ route: ROUTES.getUpcoming }),

  // One page of a Coming soon shelf, the most popular first.
  getUpcomingShelf: ({ shelf, after }: UpcomingShelfQuery): Promise<UpcomingPage> =>
    ask({
      route: ROUTES.getUpcomingShelf,
      params: { [UPCOMING_PARAMS.shelf]: shelf },
      query: after === null ? {} : { [UPCOMING_PARAMS.after]: after },
    }),

  // Upcoming movies and shows `query` finds on TMDB that no library holds, the most popular first.
  searchUpcoming: (query: string): Promise<UpcomingSearch> =>
    ask({ route: ROUTES.searchUpcoming, query: { [UPCOMING_SEARCH_PARAM]: query.trim() } }),

  // Every favourite across every library with the poster its card shows, most recently favourited first.
  listFavourites: (): Promise<PosterEntry[]> => ask({ route: ROUTES.listFavourites }),

  // Every show and season marked a favourite, most recently marked first.
  listFavouriteTitles: (): Promise<ItemSummary[]> => ask({ route: ROUTES.listFavouriteTitles }),
})
