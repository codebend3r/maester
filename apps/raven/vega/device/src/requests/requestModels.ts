import {
  type AccountNames,
  type HeldTitles,
  type MemberRequest,
  REQUESTS_SEARCH_PLACE,
  type RequestTitleCard,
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
  searchRunOf,
  upcomingShelvesOf as upcomingRunsOf,
} from '@raven/core'

import { type Screen, SCREEN_KINDS } from '@/navigation/screens'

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

// A title's card as core words it, opening the title's own page.
const titleCardOf = ({ key, title, line, isRequested }: RequestTitleCard): RequestCard => ({
  key,
  title: title.title,
  poster: title.poster,
  line,
  isRequested,
  opens: titleScreenOf(title),
})

type RequestRunProps = { list: TitleRequests | undefined; held: HeldTitles }

type UpcomingShelvesOfProps = RequestRunProps & { upcoming: Upcoming }

// Discover: movies, TV shows, documentaries and anime, each a shelf, a shelf with nothing announced left out.
export const upcomingShelvesOf = (props: UpcomingShelvesOfProps): RequestShelf[] =>
  upcomingRunsOf(props).map(({ shelf, heading, cards }) => ({
    key: shelf,
    title: heading,
    cards: cards.map(titleCardOf),
  }))

type SearchShelvesOfProps = RequestRunProps & { found: readonly UpcomingTitle[] }

// What a search of every movie and show found: one run of posters naming their kinds; none with none.
export const searchShelvesOf = (props: SearchShelvesOfProps): RequestShelf[] =>
  props.found.length === 0
    ? []
    : [{ key: REQUESTS_SEARCH_PLACE, title: null, cards: searchRunOf(props).map(titleCardOf) }]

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
