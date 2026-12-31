import {
  type Account,
  MEMBER_STATUSES,
  type MemberRequest,
  RATING_KINDS,
  RATING_SOURCES,
  type Rating,
  type RequestBudget,
  type TitleHolding,
  type TitleRequest,
  type TitleRequestAsk,
  type TitleRequests,
  UPCOMING_SHELVES,
  type Upcoming,
  type UpcomingDetails,
  type UpcomingShelf,
  type UpcomingTitle,
  isAccountId,
  requestKeyOf,
} from '@/contract'
import { formatAirDate } from '@/itemFacts'
import { joinedOrNull, saidOf } from '@/joined'
import {
  RELEASE_STATES,
  REQUESTS_COPY,
  REQUESTS_PAGES,
  type ReleaseState,
  type RequestsPage,
} from '@/requestsCopy'
import {
  REQUEST_STATES,
  type RequestStanding,
  type RequestState,
  addedRequestsOf,
  isLibraryRequest,
  pendingRequestsOf,
  requestStandingOf,
  requestStateOf,
  shownStatusOf,
} from '@/titleRequests'

// The parts that say something, joined as one of Requests' lines; null when none does.
export const requestsLineOf = (parts: readonly (string | null)[]): string | null =>
  joinedOrNull({ parts, separator: REQUESTS_COPY.separator })

const dayFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const momentFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

const nextFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

// "18 Feb 2026" from an ISO time: the day a request was made.
export const requestDayOf = (at: string): string => dayFormat.format(new Date(at))

// "18 Feb 2026, 15:00" from an ISO time: when a request was made, on All requests.
export const requestMomentOf = (at: string): string => momentFormat.format(new Date(at))

// Discover's shelves, top to bottom.
export const REQUESTS_SHELF_ORDER = [
  UPCOMING_SHELVES.movies,
  UPCOMING_SHELVES.shows,
  UPCOMING_SHELVES.documentaries,
  UPCOMING_SHELVES.anime,
] as const satisfies readonly UpcomingShelf[]

// Whether a shelf's cards say if each is a movie or a show: only where it holds both.
export const REQUESTS_SHELF_KINDS = {
  [UPCOMING_SHELVES.movies]: false,
  [UPCOMING_SHELVES.shows]: false,
  [UPCOMING_SHELVES.documentaries]: true,
  [UPCOMING_SHELVES.anime]: true,
} as const satisfies Record<UpcomingShelf, boolean>

type ShelfTitlesOfProps = { upcoming: Upcoming; shelf: UpcomingShelf }

// A shelf's titles; an older server sends no anime, which reads as none.
export const shelfTitlesOf = ({ upcoming, shelf }: ShelfTitlesOfProps): UpcomingTitle[] =>
  upcoming[shelf] ?? []

// Every title on Discover's shelves, top to bottom; none while the shelves are not read.
export const upcomingTitlesOf = (upcoming: Upcoming | undefined): UpcomingTitle[] =>
  upcoming === undefined
    ? []
    : REQUESTS_SHELF_ORDER.flatMap((shelf) => shelfTitlesOf({ upcoming, shelf }))

// The pages every account has, in tab order; the owner's All requests comes after them.
const MEMBER_PAGES = [
  REQUESTS_PAGES.discover,
  REQUESTS_PAGES.pending,
  REQUESTS_PAGES.added,
] as const satisfies readonly RequestsPage[]

const OWNER_PAGES = [
  ...MEMBER_PAGES,
  REQUESTS_PAGES.everyone,
] as const satisfies readonly RequestsPage[]

// The pages a viewer may open: every account's three, and All requests for the owner.
export const pagesFor = (isOwner: boolean): readonly RequestsPage[] =>
  isOwner ? OWNER_PAGES : MEMBER_PAGES

// Which of the caller's requests each of the two request pages holds.
const REQUEST_PICKS = {
  [REQUESTS_PAGES.pending]: pendingRequestsOf,
  [REQUESTS_PAGES.added]: addedRequestsOf,
} as const

// A page that lists the caller's own requests as posters.
export type RequestsListPage = keyof typeof REQUEST_PICKS

type RequestsOnProps = { page: RequestsListPage; list: TitleRequests | undefined }

// The requests a page holds, newest first as the server lists them; none while the list is read.
export const requestsOn = ({ page, list }: RequestsOnProps): TitleRequest[] =>
  REQUEST_PICKS[page](list)

// The title a request names, which is all its details are read by.
export const askOf = ({ type, tmdbId }: TitleRequestAsk): TitleRequestAsk => ({ type, tmdbId })

// The day a title comes out, told apart from every other day on its card: whether it has come, and the day as read and as `YYYY-MM-DD`.
export type TitleRelease = { state: ReleaseState; day: string; date: string }

type ReleaseOfProps = {
  // `YYYY-MM-DD`, or null while TMDB has no day.
  released: string | null
  // The reader's own day, `YYYY-MM-DD`, which the two compare by as text.
  today: string
}

// When a title comes out and whether that day has come; null while TMDB has no day for it.
export const releaseOf = ({ released, today }: ReleaseOfProps): TitleRelease | null => {
  const day = formatAirDate(released)
  if (released === null || day === null) return null
  const date = released.slice(0, 10)
  const state = date <= today ? RELEASE_STATES.out : RELEASE_STATES.coming
  return { state, day, date }
}

// A Metascore out of 100 as the one rating it is; none for a title with no score.
export const metascoreRatingsOf = (metacritic: number | null): Rating[] =>
  metacritic === null
    ? []
    : [
        {
          source: RATING_SOURCES.metacritic,
          kind: RATING_KINDS.critic,
          value: metacritic / 10,
          votes: null,
        },
      ]

type UpcomingRatingsOfProps = Pick<UpcomingTitle, 'ratings' | 'metacritic'>

// Every score a title has, for its card's strip or its page's panel: the server's list, or the one Metascore an older server sends.
export const upcomingRatingsOf = ({ ratings, metacritic }: UpcomingRatingsOfProps): Rating[] =>
  ratings.length > 0 ? ratings : metascoreRatingsOf(metacritic ?? null)

type UpcomingNotesOfProps = {
  title: UpcomingTitle
  // Whether the card names its kind: only where movies and shows sit together.
  isKindShown: boolean
}

// What a title's card says in words under the day it comes out and its scores, where those have lines of their own: its kind where movies and shows sit together.
export const upcomingNotesOf = ({ title, isKindShown }: UpcomingNotesOfProps): string[] =>
  isKindShown ? [REQUESTS_COPY.kinds[title.type]] : []

// What a request's card says of where it stands: in the library, or how far its download got.
export const requestStandingLabelOf = (request: TitleRequest): string =>
  isLibraryRequest(request)
    ? REQUESTS_COPY.requests.inLibrary
    : REQUESTS_COPY.statuses[shownStatusOf(request)].label

// What a request's card says under the day it comes out, where that day has a line of its own: its kind and the day it was asked for.
export const requestNotesOf = (request: TitleRequest): string[] => [
  REQUESTS_COPY.kinds[request.type],
  REQUESTS_COPY.requests.requestedOn(requestDayOf(request.requestedAt)),
]

type KindOfProps = Pick<UpcomingDetails, 'kind' | 'type'>

// What a title is: a movie, a show, a documentary or anime as the server names it, else its type alone from an older server.
export const kindOf = ({ kind, type }: KindOfProps): string =>
  kind === undefined ? REQUESTS_COPY.kinds[type] : REQUESTS_COPY.upcomingKinds[kind]

// A title's facts on its own page but the day it comes out and its scores, which a page sets apart: its kind, its length and its genres.
export const titleNotesOf = (details: UpcomingDetails): string[] =>
  saidOf([
    kindOf(details),
    details.runtime === null ? null : REQUESTS_COPY.minutes(details.runtime),
    ...details.genres,
  ])

// An account's email by its id, as the owner reads the members.
export type AccountNames = ReadonlyMap<string, string>

// The members as the owner reads them, an id and an email each; undefined while they are not read.
type NamedMembers = readonly Pick<Account, 'id' | 'email'>[] | undefined

// The members' emails by account id; none while the members are not read.
export const accountNamesOf = (members: NamedMembers): AccountNames =>
  new Map((members ?? []).map(({ id, email }) => [id, email]))

type AccountNameOfProps = { id: string; names: AccountNames }

// An account as the owner reads it: its email, its id while its email is unknown, else this server's one account.
export const accountNameOf = ({ id, names }: AccountNameOfProps): string => {
  const email = names.get(id) ?? null
  if (email !== null) return email
  return isAccountId(id) ? id : REQUESTS_COPY.everyone.thisServer
}

type MemberRequesterOfProps = { request: MemberRequest; names: AccountNames }

// Who put a title on its way: the account that asked, or the downloader that took it on with nobody asking.
export const memberRequesterOf = ({ request, names }: MemberRequesterOfProps): string =>
  request.requestedBy === null
    ? REQUESTS_COPY.everyone.downloaders[request.type]
    : accountNameOf({ id: request.requestedBy, names })

// One of All requests' rows as one line: how far its download got, whose it was and when.
export const everyoneLineOf = ({ request, names }: MemberRequesterOfProps): string | null =>
  requestsLineOf([
    REQUESTS_COPY.statuses[shownStatusOf(request)].label,
    memberRequesterOf({ request, names }),
    requestMomentOf(request.requestedAt),
  ])

// What names whoever asked for a title: the viewer's own email, and for the owner everyone's requests and the members' emails.
export type RequesterReads = {
  // The viewer's own email; null while unknown.
  ownEmail: string | null
  // Every account's requests, read for the owner alone; undefined for anyone else.
  everyone: readonly MemberRequest[] | undefined
  names: AccountNames
}

type RequesterOfProps = RequesterReads & { ask: TitleRequestAsk; request: TitleRequest | null }

/**
 * Who asked for the title, by email where the viewer may know it: their own, any account's for
 * the owner (the one read of requests that names accounts), the downloader's for a title it took
 * on with nobody asking, else someone.
 */
export const requesterOf = ({
  ask,
  request,
  ownEmail,
  everyone,
  names,
}: RequesterOfProps): string => {
  const downloader = REQUESTS_COPY.everyone.downloaders[ask.type]
  if (request === null || request.isHeld) return downloader
  if (request.isMine) return ownEmail ?? REQUESTS_COPY.request.you
  const listed = everyone?.find((entry) => requestKeyOf(entry) === requestKeyOf(ask)) ?? null
  if (listed === null) return REQUESTS_COPY.request.someone
  return memberRequesterOf({ request: listed, names })
}

type RequestedNoteOfProps = RequesterReads & { ask: TitleRequestAsk; standing: RequestStanding }

// Who asked for a requested title and on which day; a title only its arr holds has no day.
export const requestedNoteOf = ({ ask, standing, ...reads }: RequestedNoteOfProps): string => {
  const who = requesterOf({ ask, request: standing.request, ...reads })
  return standing.request === null
    ? REQUESTS_COPY.request.requestedBy(who)
    : REQUESTS_COPY.request.requestedByOn({ who, day: requestDayOf(standing.request.requestedAt) })
}

// The day's requests spent, and when the next comes back once the server says.
export const spentNotesOf = ({ limit, nextAt }: RequestBudget): string[] =>
  saidOf([
    REQUESTS_COPY.request.spent(limit),
    nextAt === null ? null : REQUESTS_COPY.request.nextAt(nextFormat.format(new Date(nextAt))),
  ])

type RequestControlOfProps = RequesterReads & {
  ask: TitleRequestAsk
  list: TitleRequests | undefined
  holding: TitleHolding | undefined
  // Whether the title's arr is still being asked.
  isReading: boolean
  // Why the last ask did not go through; null with none.
  failure: string | null
}

type ControlNotesOfProps = Omit<RequestControlOfProps, 'holding' | 'isReading'> & {
  state: RequestState
  standing: RequestStanding | null
}

// The lines under the request button; none for a title in a library, or while anything is still read.
const controlNotesOf = ({
  ask,
  list,
  state,
  standing,
  failure,
  ...reads
}: ControlNotesOfProps): string[] => {
  const copy = REQUESTS_COPY.request
  if (list === undefined) return []
  if (state === REQUEST_STATES.inLibrary || state === REQUEST_STATES.loading) return []
  if (standing !== null) {
    const status = REQUESTS_COPY.statuses[standing.status]
    return [`${status.label}: ${status.line}`, requestedNoteOf({ ask, standing, ...reads })]
  }
  if (state === REQUEST_STATES.off) return [copy.off[ask.type]]
  if (state === REQUEST_STATES.spent) return spentNotesOf(list.budget)
  return saidOf([
    copy.left(list.budget),
    copy.explain,
    failure === null ? null : `${copy.failed} ${failure}`,
  ])
}

// The request button's state, the lines under it, and the library's item it opens where a library holds the title.
export type RequestControl = { state: RequestState; notes: string[]; libraryItemId: number | null }

/**
 * What a title's page shows of its request: the way to the title in its library, once one holds
 * it; nothing while the requests and the title's arr are read; where it stands, what that means
 * and who asked once it is requested or held; that requests of its kind are off; the day's budget
 * spent, and when the next comes back; else the button, what is left today and what one request
 * does.
 */
export const requestControlOf = ({
  ask,
  list,
  holding,
  isReading,
  ...rest
}: RequestControlOfProps): RequestControl => {
  const standing = requestStandingOf({ list, ask, holding })
  const libraryItemId = holding?.libraryItemId ?? null
  const state = requestStateOf({ ask, list, libraryItemId, standing, isReading })
  return {
    state,
    libraryItemId,
    notes: controlNotesOf({ ask, list, state, standing, ...rest }),
  }
}

type OwnerAccount = Pick<Account, 'isOwner' | 'status'> | undefined

// Whether `GET /api/me` says the viewer is the approved owner; the server stays the authority on each call.
export const isApprovedOwner = (me: OwnerAccount): boolean =>
  me !== undefined && me.isOwner && me.status === MEMBER_STATUSES.approved
