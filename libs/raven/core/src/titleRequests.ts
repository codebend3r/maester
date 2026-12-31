import type { FilmographyEntry } from '@/contract/people'
import {
  type ArrStanding,
  REQUEST_STATUSES,
  type RequestStatus,
  type TitleRequest,
  type TitleRequestAsk,
  type TitleRequests,
  requestKeyOf,
} from '@/contract/requests'
import { oneOf } from '@/schema'

// A request a scan has added to a library, which its card opens there.
export type LibraryRequest = TitleRequest & { libraryItemId: number }

export const isLibraryRequest = (request: TitleRequest): request is LibraryRequest =>
  request.libraryItemId !== null

// Whether a request is fulfilled: a library holds it, or its download is whole and on its way into one.
const isAddedRequest = (request: TitleRequest): boolean =>
  isLibraryRequest(request) || request.status === REQUEST_STATUSES.downloaded

// The caller's own requests, newest first as the server lists them; none while the list is read.
export const myRequestsOf = (list: TitleRequests | undefined): TitleRequest[] =>
  list?.requests.filter((request) => request.isMine) ?? []

// How many requests the caller made, once the list is read.
export const myRequestCountOf = (list: TitleRequests | undefined): number | undefined =>
  list === undefined ? undefined : myRequestsOf(list).length

// What a list of the caller's requests shows: the requests still being read, a failed read, none to list, or the list.
export const REQUESTS_STATES = {
  reading: 'reading',
  failed: 'failed',
  none: 'none',
  listed: 'listed',
} as const

export type RequestsState = (typeof REQUESTS_STATES)[keyof typeof REQUESTS_STATES]

// Where the read of a list stands, as any query library reports it.
type RequestsRead = { isPending: boolean; isError: boolean }

type RequestsStateOfProps = {
  query: RequestsRead
  // How many requests the list holds.
  count: number
}

export const requestsStateOf = ({ query, count }: RequestsStateOfProps): RequestsState => {
  if (query.isPending) return REQUESTS_STATES.reading
  if (query.isError) return REQUESTS_STATES.failed
  return count === 0 ? REQUESTS_STATES.none : REQUESTS_STATES.listed
}

/**
 * Every title on its way for the caller: their own requests, and the titles
 * still to come that an arr holds without anyone asking, which every account
 * sees. So whatever a title's page calls requested shows in one of the two
 * lists below, unless it was another account's request.
 */
const requestedFor = (list: TitleRequests | undefined): TitleRequest[] =>
  list?.requests.filter((request) => request.isMine || request.isHeld) ?? []

// The titles on their way for the caller that are not fulfilled yet.
export const pendingRequestsOf = (list: TitleRequests | undefined): TitleRequest[] =>
  requestedFor(list).filter((request) => !isAddedRequest(request))

// The titles on their way for the caller that are fulfilled: in a library, or downloaded and moving into one.
export const addedRequestsOf = (list: TitleRequests | undefined): TitleRequest[] =>
  requestedFor(list).filter(isAddedRequest)

type RequestOfProps = { list: TitleRequests | undefined; ask: TitleRequestAsk }

// The request for a title, or null while nobody has made one (or the list is still read).
export const requestOf = ({ list, ask }: RequestOfProps): TitleRequest | null =>
  list?.requests.find((request) => requestKeyOf(request) === requestKeyOf(ask)) ?? null

type IsFilmRequestedProps = {
  list: TitleRequests | undefined
  film: Pick<FilmographyEntry, 'type' | 'tmdbId' | 'item'>
}

// Whether a film on someone's page is on its way: requested, and in no library yet.
export const isFilmRequested = ({ list, film }: IsFilmRequestedProps): boolean =>
  film.item === null && requestOf({ list, ask: film }) !== null

/**
 * Where a request stands as an app shows it: the server's status, or
 * `awaitingRelease` for a `notDownloadable` title that is not out yet.
 */
export const SHOWN_STATUSES = {
  ...REQUEST_STATUSES,
  awaitingRelease: 'awaitingRelease',
} as const

export type ShownStatus = (typeof SHOWN_STATUSES)[keyof typeof SHOWN_STATUSES]

export const isShownStatus = oneOf(Object.values(SHOWN_STATUSES))

// What a shown status is sent as: `awaitingRelease` goes out as `notDownloadable` with its flag, which an older app reads.
export const sentStatusOf = (shown: ShownStatus): ShownStatusOfProps =>
  shown === SHOWN_STATUSES.awaitingRelease
    ? { status: REQUEST_STATUSES.notDownloadable, isAwaitingRelease: true }
    : { status: shown, isAwaitingRelease: false }

type ShownStatusOfProps = { status: RequestStatus; isAwaitingRelease?: boolean }

export const shownStatusOf = ({ status, isAwaitingRelease }: ShownStatusOfProps): ShownStatus =>
  status === REQUEST_STATUSES.notDownloadable && !!isAwaitingRelease
    ? SHOWN_STATUSES.awaitingRelease
    : status

// Where a requested title stands, and Raven's request for it: null while only its arr holds it.
export type RequestStanding = { status: ShownStatus; request: TitleRequest | null }

type RequestStandingOfProps = RequestOfProps & { holding: ArrStanding | undefined }

// Raven's request for the title, else its arr's holding of it; null while it is free to request.
export const requestStandingOf = ({
  list,
  ask,
  holding,
}: RequestStandingOfProps): RequestStanding | null => {
  const request = requestOf({ list, ask })
  if (request !== null) return { status: shownStatusOf(request), request }
  const held = holding?.status ?? null
  if (held === null) return null
  return {
    status: shownStatusOf({ status: held, isAwaitingRelease: holding?.isAwaitingRelease ?? false }),
    request: null,
  }
}

// What a title's request control shows: nothing yet, the way to the title in its library, requests off, where the title stands, the budget spent, or the button.
export const REQUEST_STATES = {
  loading: 'loading',
  inLibrary: 'inLibrary',
  off: 'off',
  requested: 'requested',
  spent: 'spent',
  open: 'open',
} as const

export type RequestState = (typeof REQUEST_STATES)[keyof typeof REQUEST_STATES]

type RequestStateOfProps = RequestOfProps & {
  // The library's item for the title; null while no library holds it.
  libraryItemId: number | null
  standing: RequestStanding | null
  // Whether the title's arr is still being asked.
  isReading: boolean
}

// Which state the control is in, from the requests and the title's arr as the server last answered them.
export const requestStateOf = ({
  ask,
  list,
  libraryItemId,
  standing,
  isReading,
}: RequestStateOfProps): RequestState => {
  if (libraryItemId !== null) return REQUEST_STATES.inLibrary
  if (list === undefined || isReading) return REQUEST_STATES.loading
  if (standing !== null) return REQUEST_STATES.requested
  if (!list.kinds[ask.type]) return REQUEST_STATES.off
  if (list.budget.left === 0) return REQUEST_STATES.spent
  return REQUEST_STATES.open
}

type WithMadeRequestProps = { list: TitleRequests | undefined; made: TitleRequest }

/**
 * The list with a request just made at its head and one fewer left today
 * (none taken from whoever has no limit), so a page shows where the title
 * stands the moment the server takes it, before the list is read again.
 */
export const withMadeRequest = ({
  list,
  made,
}: WithMadeRequestProps): TitleRequests | undefined => {
  if (list === undefined) return list
  const others = list.requests.filter((request) => requestKeyOf(request) !== requestKeyOf(made))
  const budget = list.budget.isUnlimited
    ? list.budget
    : { ...list.budget, left: Math.max(0, list.budget.left - 1) }
  return { ...list, requests: [made, ...others], budget }
}
