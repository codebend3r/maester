import {
  type AccountNames,
  type CardStanding,
  type DateFormat,
  type FoundTitle,
  type HeldTitles,
  type MemberRequest,
  REQUESTS_COPY,
  REQUESTS_SEARCH_PLACE,
  type Rating,
  type RequestTitleCard,
  type TitleRequest,
  type TitleRequestAsk,
  type TitleRequests,
  type Upcoming,
  type UpcomingDetails,
  type UpcomingShelf,
  askOf,
  everyoneLineOf,
  formatMomentDay,
  isLibraryRequest,
  requestCardStandingOf,
  requestKeyOf,
  requestsLineOf,
  searchRunOf,
  upcomingRatingsOf,
  upcomingShelvesOf as upcomingRunsOf,
} from '@raven/core'

import { type Screen, SCREEN_KINDS } from '@/navigation/screens'

// One poster on Requests, and the screen it opens.
export type RequestCard = {
  key: string
  title: string
  // Its poster's path on TMDB.
  poster: string | null
  // The day it comes out, `YYYY-MM-DD`; null while TMDB has none or it is still read.
  released: string | null
  isReleaseReading: boolean
  // Every score it has; none while it is still to come.
  ratings: readonly Rating[]
  // Its quieter facts on one line, such as its kind; null with none.
  notes: string | null
  // Where its request stands, on a line of its own under the notes; null while nobody asked for it.
  standing: CardStanding | null
  // Whether it wears the green check.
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

/**
 * A run of posters under its heading. `shelf` is the one of Discover's its heading opens on a page
 * of its own; both are null for a page that is one run.
 */
export type RequestShelf = {
  key: string
  title: string | null
  shelf: UpcomingShelf | null
  cards: RequestCard[]
}

// A title's card, opening the title's own page: its day, its scores, its notes and its request's standing each apart.
export const titleCardOf = ({
  key,
  title,
  notes,
  standing,
  isRequested,
}: RequestTitleCard): RequestCard => ({
  key,
  title: title.title,
  poster: title.poster,
  released: title.released,
  isReleaseReading: false,
  ratings: upcomingRatingsOf(title),
  notes: requestsLineOf(notes),
  standing,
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
    shelf,
    cards: cards.map(titleCardOf),
  }))

type SearchShelvesOfProps = RequestRunProps & { found: readonly FoundTitle[] }

// What a search of every movie and show found: one run of posters naming their kinds; none with none.
export const searchShelvesOf = (props: SearchShelvesOfProps): RequestShelf[] =>
  props.found.length === 0
    ? []
    : [
        {
          key: REQUESTS_SEARCH_PLACE,
          title: null,
          shelf: null,
          cards: searchRunOf(props).map(titleCardOf),
        },
      ]

type AskedForProps = {
  request: TitleRequest
  // How the account writes its dates.
  dateFormat: DateFormat
}

// The day a request was made; null for a time that cannot be read.
const askedDayOf = ({ request, dateFormat }: AskedForProps): string | null =>
  formatMomentDay({ value: request.requestedAt, format: dateFormat })

type RequestCardOfProps = AskedForProps & {
  // The title's TMDB details: its poster, the day it comes out and its scores; undefined while they are read.
  details: UpcomingDetails | undefined
}

const requestedOnOf = (props: AskedForProps): string | null => {
  const day = askedDayOf(props)
  return day === null ? null : REQUESTS_COPY.requests.requestedOn(day)
}

// One of the caller's requests as Settings' row: its title over its kind and day, where it stands, and the screen it opens.
export type RequestRow = { label: string; hint: string | null; value: string; opens: Screen }

export const requestRowOf = ({ request, dateFormat }: AskedForProps): RequestRow => ({
  label: request.title,
  hint: requestsLineOf([REQUESTS_COPY.kinds[request.type], askedDayOf({ request, dateFormat })]),
  value: requestCardStandingOf(request).label,
  opens: opensOf(request),
})

// One of the caller's requests as a poster: its kind and the day it was asked for, then where it stands.
export const requestCardOf = ({
  request,
  dateFormat,
  details,
}: RequestCardOfProps): RequestCard => ({
  key: `request:${requestKeyOf(request)}`,
  title: request.title,
  poster: details?.poster ?? null,
  released: details?.released ?? null,
  isReleaseReading: details === undefined,
  ratings: details === undefined ? [] : upcomingRatingsOf(details),
  notes: requestsLineOf([
    REQUESTS_COPY.kinds[request.type],
    requestedOnOf({ request, dateFormat }),
  ]),
  standing: requestCardStandingOf(request),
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
