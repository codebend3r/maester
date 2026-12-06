import {
  type AccountNames,
  type MemberRequest,
  REQUESTS_COPY,
  REQUESTS_SHELF_KINDS,
  REQUESTS_SHELF_ORDER,
  type TitleRequest,
  type TitleRequestAsk,
  type TitleRequests,
  type Upcoming,
  type UpcomingDetails,
  type UpcomingTitle,
  askOf,
  everyoneLineOf,
  isLibraryRequest,
  requestCardLineOf,
  requestKeyOf,
  requestOf,
  shelfTitlesOf,
  upcomingCardLineOf,
} from '@raven/core'

import { type Screen, SCREEN_KINDS } from '@/navigation/screens'

// The keys of the titles a downloader holds already, though nobody asked through Raven.
export type HeldTitles = ReadonlySet<string>

// One poster on Requests: its title, its poster path on TMDB, its line, whether it wears the green check, and the screen it opens.
export type RequestCard = {
  key: string
  title: string
  poster: string | null
  line: string | null
  isRequested: boolean
  opens: Screen
}

// A title's own Requests page, where it can be requested.
const titleScreenOf = (ask: TitleRequestAsk): Screen => ({
  kind: SCREEN_KINDS.requestTitle,
  ask: askOf(ask),
})

// Where a request leads: its library's item once a scan added it, else its own page.
const opensOf = (request: TitleRequest): Screen =>
  isLibraryRequest(request)
    ? { kind: SCREEN_KINDS.item, itemId: request.libraryItemId }
    : titleScreenOf(request)

// A run of posters under its heading; the heading is null for a page that is one run.
export type RequestShelf = { key: string; title: string | null; cards: RequestCard[] }

type TitleCardProps = {
  title: UpcomingTitle
  // Where the card sits, which keeps its key apart from the same title's elsewhere: a shelf, or the search.
  place: string
  isKindShown: boolean
  list: TitleRequests | undefined
  held: HeldTitles
}

/**
 * A title out lately or still to come, or one a search found, as every Raven's card: where its
 * request stands, its Metascore once it is out and has one or else the day it comes out, and its
 * kind where movies and shows sit together. A title requested through Raven, or that its Sonarr
 * or Radarr holds already, wears the green check.
 */
const titleCard = ({ title, place, isKindShown, list, held }: TitleCardProps): RequestCard => {
  const request = requestOf({ list, ask: title })
  return {
    key: `${place}:${requestKeyOf(title)}`,
    title: title.title,
    poster: title.poster,
    line: upcomingCardLineOf({ title, isKindShown, request }),
    isRequested: request !== null || held.has(requestKeyOf(title)),
    opens: titleScreenOf(title),
  }
}

type UpcomingShelvesOfProps = {
  upcoming: Upcoming
  list: TitleRequests | undefined
  held: HeldTitles
}

// Discover: movies, TV shows, documentaries and anime, each a shelf, a shelf with nothing announced left out.
export const upcomingShelvesOf = ({
  upcoming,
  list,
  held,
}: UpcomingShelvesOfProps): RequestShelf[] =>
  REQUESTS_SHELF_ORDER.flatMap((shelf) => {
    const titles = shelfTitlesOf({ upcoming, shelf })
    return titles.length === 0
      ? []
      : [
          {
            key: shelf,
            title: REQUESTS_COPY.shelves[shelf],
            cards: titles.map((title) =>
              titleCard({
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
const SEARCH_PLACE = 'search'

type SearchShelvesOfProps = {
  found: readonly UpcomingTitle[]
  list: TitleRequests | undefined
  held: HeldTitles
}

// What a search of every movie and show found: one run of posters naming their kinds; none with none.
export const searchShelvesOf = ({ found, list, held }: SearchShelvesOfProps): RequestShelf[] =>
  found.length === 0
    ? []
    : [
        {
          key: SEARCH_PLACE,
          title: null,
          cards: found.map((title) =>
            titleCard({ title, place: SEARCH_PLACE, isKindShown: true, list, held }),
          ),
        },
      ]

type RequestCardOfProps = {
  request: TitleRequest
  // The title's TMDB details, its poster and the day it comes out; undefined while they are read.
  details: UpcomingDetails | undefined
}

// One of the caller's requests as a poster: where it stands, its kind, the day it comes out and the day it was asked for.
export const requestCardOf = ({ request, details }: RequestCardOfProps): RequestCard => ({
  key: `request:${requestKeyOf(request)}`,
  title: request.title,
  poster: details?.poster ?? null,
  line: requestCardLineOf({ request, released: details?.released ?? null }),
  isRequested: false,
  opens: opensOf(request),
})

// One of All requests' rows: the title, then how far its download got, whose it was and when, and the screen it opens.
export type EveryoneRow = { key: string; title: string; line: string | null; opens: Screen }

type EveryoneRowsOfProps = { requests: readonly MemberRequest[]; names: AccountNames }

// The owner's All requests: every request any account made and every held title, newest first.
export const everyoneRowsOf = ({ requests, names }: EveryoneRowsOfProps): EveryoneRow[] =>
  requests.map((request) => ({
    key: `everyone:${requestKeyOf(request)}`,
    title: request.title,
    line: everyoneLineOf({ request, names }),
    opens: opensOf(request),
  }))
