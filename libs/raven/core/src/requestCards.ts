import {
  type TitleRequests,
  type Upcoming,
  type UpcomingShelf,
  type UpcomingTitle,
  requestKeyOf,
} from '@/contract'
import { REQUESTS_COPY } from '@/requestsCopy'
import {
  REQUESTS_SHELF_KINDS,
  REQUESTS_SHELF_ORDER,
  shelfTitlesOf,
  upcomingCardLineOf,
} from '@/requestsPage'
import { requestOf } from '@/titleRequests'

// The keys of the titles a downloader holds already, though nobody asked through Raven.
export type HeldTitles = ReadonlySet<string>

/**
 * A title on Requests as every Raven's card says it: its name, its TMDB poster path, its line and
 * whether it wears the green check; each app draws it, and opens the title's own page, its way.
 */
export type RequestTitleCard = {
  // Unique on the page: the card's place and the title's key.
  key: string
  title: UpcomingTitle
  line: string | null
  isRequested: boolean
}

type RequestTitleCardOfProps = {
  title: UpcomingTitle
  // Where the card sits, which keeps its key apart from the same title's elsewhere: a shelf, or the search.
  place: string
  // Whether the card names its kind: only where movies and shows sit together.
  isKindShown: boolean
  list: TitleRequests | undefined
  held: HeldTitles
}

/**
 * A title out lately or still to come, or one a search found: where its request stands, its
 * Metascore once it is out and has one or else the day it comes out, and its kind where movies and
 * shows sit together. A title requested through Raven, or that its Sonarr or Radarr holds already,
 * wears the green check.
 */
const requestTitleCardOf = ({
  title,
  place,
  isKindShown,
  list,
  held,
}: RequestTitleCardOfProps): RequestTitleCard => {
  const request = requestOf({ list, ask: title })
  return {
    key: `${place}:${requestKeyOf(title)}`,
    title,
    line: upcomingCardLineOf({ title, isKindShown, request }),
    isRequested: request !== null || held.has(requestKeyOf(title)),
  }
}

// One of Discover's shelves: which it is, its heading and its cards.
export type UpcomingShelfRun = { shelf: UpcomingShelf; heading: string; cards: RequestTitleCard[] }

type RequestRunProps = { list: TitleRequests | undefined; held: HeldTitles }

type UpcomingShelvesOfProps = RequestRunProps & { upcoming: Upcoming }

// Discover: movies, TV shows, documentaries and anime, each a shelf, a shelf with nothing announced left out.
export const upcomingShelvesOf = ({
  upcoming,
  list,
  held,
}: UpcomingShelvesOfProps): UpcomingShelfRun[] =>
  REQUESTS_SHELF_ORDER.flatMap((shelf) => {
    const titles = shelfTitlesOf({ upcoming, shelf })
    return titles.length === 0
      ? []
      : [
          {
            shelf,
            heading: REQUESTS_COPY.shelves[shelf],
            cards: titles.map((title) =>
              requestTitleCardOf({
                title,
                place: shelf,
                isKindShown: REQUESTS_SHELF_KINDS[shelf],
                list,
                held,
              }),
            ),
          },
        ]
  })

// The search's place, which keeps its cards' keys apart from the shelves'.
export const REQUESTS_SEARCH_PLACE = 'search'

type SearchRunOfProps = RequestRunProps & { found: readonly UpcomingTitle[] }

// What a search of every movie and show found, each naming its kind as the shelves' cards are.
export const searchRunOf = ({ found, list, held }: SearchRunOfProps): RequestTitleCard[] =>
  found.map((title) =>
    requestTitleCardOf({
      title,
      place: REQUESTS_SEARCH_PLACE,
      isKindShown: true,
      list,
      held,
    }),
  )
