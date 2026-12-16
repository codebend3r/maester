import {
  type Account,
  MEMBER_STATUSES,
  type MemberRequest,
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

type JoinedOrNullProps = { parts: readonly (string | null)[]; separator: string }

// The parts that say something, neither missing nor empty, joined as one line; null when none does.
export const joinedOrNull = ({ parts, separator }: JoinedOrNullProps): string | null => {
  const said = parts.filter((part): part is string => part !== null && part !== '')
  return said.length === 0 ? null : said.join(separator)
}

// The parts that say something, joined as one of Requests' lines; null when none does.
export const requestsLineOf = (parts: readonly (string | null)[]): string | null =>
  joinedOrNull({ parts, separator: REQUESTS_COPY.separator })

// The parts that say something, as a list.
const saidOf = (parts: readonly (string | null)[]): string[] =>
  parts.filter((part): part is string => part !== null && part !== '')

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

type DayOrScoreOfProps = Pick<UpcomingTitle, 'released' | 'metacritic'>

// What a title's card says of it in time: its Metascore once it is out and has one, else the day it comes out.
export const dayOrScoreOf = ({ released, metacritic }: DayOrScoreOfProps): string | null => {
  const score = metacritic ?? null
  return score === null ? formatAirDate(released) : REQUESTS_COPY.metacritic(score)
}

type UpcomingFactsOfProps = {
  title: UpcomingTitle
  // Whether the card names its kind: only where movies and shows sit together.
  isKindShown: boolean
}

// A title's facts on its card: its Metascore or the day it comes out, and its kind where movies and shows sit together.
const upcomingFactsOf = ({ title, isKindShown }: UpcomingFactsOfProps): string[] =>
  saidOf([dayOrScoreOf(title), isKindShown ? REQUESTS_COPY.kinds[title.type] : null])

/**
 * What a title's card says under the day it comes out, where that day has a line of its own: its
 * kind where movies and shows sit together, and its Metascore once it has one.
 */
export const upcomingNotesOf = ({ title, isKindShown }: UpcomingFactsOfProps): string[] => {
  const score = title.metacritic ?? null
  return saidOf([
    isKindShown ? REQUESTS_COPY.kinds[title.type] : null,
    score === null ? null : REQUESTS_COPY.metacritic(score),
  ])
}

type UpcomingCardLineOfProps = UpcomingFactsOfProps & { request: TitleRequest | null }

/**
 * A title's card as one line: where its request stands first, since a card's line is cut at its
 * width, then its facts.
 */
export const upcomingCardLineOf = ({
  title,
  isKindShown,
  request,
}: UpcomingCardLineOfProps): string | null =>
  requestsLineOf([
    request === null ? null : REQUESTS_COPY.statuses[shownStatusOf(request)].label,
    ...upcomingFactsOf({ title, isKindShown }),
  ])

// What a request's card says of where it stands: in the library, or how far its download got.
export const requestStandingLabelOf = (request: TitleRequest): string =>
  isLibraryRequest(request)
    ? REQUESTS_COPY.requests.inLibrary
    : REQUESTS_COPY.statuses[shownStatusOf(request)].label

type RequestFactsOfProps = {
  request: TitleRequest
  // The day the title comes out, from its details once read; null while they are not.
  released: string | null
}

// What a request's card says under the day it comes out, where that day has a line of its own: its kind and the day it was asked for.
export const requestNotesOf = (request: TitleRequest): string[] => [
  REQUESTS_COPY.kinds[request.type],
  REQUESTS_COPY.requests.requestedOn(requestDayOf(request.requestedAt)),
]

// A request's facts on its card: its kind, the day it comes out and the day it was asked for.
const requestFactsOf = ({ request, released }: RequestFactsOfProps): string[] =>
  saidOf([
    REQUESTS_COPY.kinds[request.type],
    formatAirDate(released),
    REQUESTS_COPY.requests.requestedOn(requestDayOf(request.requestedAt)),
  ])

// A request's card as one line: where it stands first, since a card's line is cut at its width, then its facts.
export const requestCardLineOf = (props: RequestFactsOfProps): string | null =>
  requestsLineOf([requestStandingLabelOf(props.request), ...requestFactsOf(props)])

type KindOfProps = Pick<UpcomingDetails, 'kind' | 'type'>

// What a title is: a movie, a show, a documentary or anime as the server names it, else its type alone from an older server.
export const kindOf = ({ kind, type }: KindOfProps): string =>
  kind === undefined ? REQUESTS_COPY.kinds[type] : REQUESTS_COPY.upcomingKinds[kind]

// A title's facts on its own page but the day it comes out, which a page may set apart: its Metascore once it has one, its kind, its length and its genres.
export const titleNotesOf = (details: UpcomingDetails): string[] => {
  const score = details.metacritic
  return saidOf([
    score === null ? null : REQUESTS_COPY.metacritic(score),
    kindOf(details),
    details.runtime === null ? null : REQUESTS_COPY.minutes(details.runtime),
    ...details.genres,
  ])
}

// A title's facts on its own page: the day it comes out, its Metascore once it has one, its kind, its length and its genres.
export const titleFactsOf = (details: UpcomingDetails): string[] =>
  saidOf([formatAirDate(details.released), ...titleNotesOf(details)])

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

// The request button's state and the lines under it.
export type RequestControl = { state: RequestState; notes: string[] }

/**
 * What a title's page shows of its request: nothing while the requests and the title's arr are
 * read; where it stands, what that means and who asked once it is requested or held; that
 * requests of its kind are off; the day's budget spent, and when the next comes back; else the
 * button, what is left today and what one request does.
 */
export const requestControlOf = ({
  ask,
  list,
  holding,
  isReading,
  failure,
  ...reads
}: RequestControlOfProps): RequestControl => {
  const copy = REQUESTS_COPY.request
  const standing = requestStandingOf({ list, ask, holding })
  const state = requestStateOf({ ask, list, standing, isReading })
  if (list === undefined || state === REQUEST_STATES.loading) return { state, notes: [] }
  if (standing !== null) {
    const status = REQUESTS_COPY.statuses[standing.status]
    return {
      state,
      notes: [`${status.label}: ${status.line}`, requestedNoteOf({ ask, standing, ...reads })],
    }
  }
  if (state === REQUEST_STATES.off) return { state, notes: [copy.off[ask.type]] }
  if (state === REQUEST_STATES.spent) return { state, notes: spentNotesOf(list.budget) }
  return {
    state,
    notes: saidOf([
      copy.left(list.budget),
      copy.explain,
      failure === null ? null : `${copy.failed} ${failure}`,
    ]),
  }
}

type OwnerAccount = Pick<Account, 'isOwner' | 'status'> | undefined

// Whether `GET /api/me` says the viewer is the approved owner; the server stays the authority on each call.
export const isApprovedOwner = (me: OwnerAccount): boolean =>
  me !== undefined && me.isOwner && me.status === MEMBER_STATUSES.approved
