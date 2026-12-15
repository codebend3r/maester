import {
  AUTH_API_PREFIX,
  AUTH_HEADERS,
  AUTH_SCHEME,
  HTTP_METHODS,
  type AuthRefusal,
  isAuthRefusal,
  MEDIA_TICKET_PARAM,
  type MediaOrigin,
} from '@/contract'
import { isUnreachableAnswer } from '@/desktop/webHost'
import { fillPath, pathWithQuery } from '@/query'
import { type Route, type RouteMethod } from '@/routes'
import { type Guard, decode, isRecord, isString, isStringArray } from '@/schema'
import { CONTENT_TYPES, HEADERS, HTTP_STATUSES, mimeEssence } from '@shared/http'

/**
 * The slice of `fetch` the client uses, spelled out structurally so this
 * library needs no DOM or Node typings: the browser's `fetch`, Node's, and
 * React Native's all satisfy it.
 */
export type FetchInit = {
  method?: string
  headers?: Record<string, string>
  body?: string
}

export type FetchResponse = {
  ok: boolean
  status: number
  statusText: string
  json: () => Promise<unknown>
  text: () => Promise<string>
}

// A media origin and the ticket that opens a video on it, which stands in for the cookie.
export type MediaAccess = { origin: MediaOrigin; ticket: string }

// What a media address is built from: an origin's address and the ticket it takes, whatever its kind.
export type TicketedOrigin = { origin: Pick<MediaOrigin, 'url'>; ticket: string }

export type FetchLike = (url: string, init?: FetchInit) => Promise<FetchResponse>

type ApiErrorProps = {
  status: number
  message: string
  refusal?: AuthRefusal | null
  isServerUnreachable?: boolean
}

export class ApiError extends Error {
  readonly status: number
  readonly refusal: AuthRefusal | null
  // Whether the answer came from in front of a server out of reach (see `isUnreachableAnswer`).
  readonly isServerUnreachable: boolean

  constructor({ status, message, refusal = null, isServerUnreachable = false }: ApiErrorProps) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.refusal = refusal
    this.isServerUnreachable = isServerUnreachable
  }
}

// HTTP's Locked: what the server answers for a locked library's videos until its PIN is entered.
export const LOCKED_STATUS = HTTP_STATUSES.locked

// A call refused because what it asked for sits in a locked library.
export const isLockedError = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.status === LOCKED_STATUS

// A call refused because nothing is there: a 404, which no retry fixes.
export const isNotFoundError = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.status === HTTP_STATUSES.notFound

type ErrorMessageProps = { body: unknown; fallback: string }

// Nest's error body carries `message` as a string or, for validation, a list; PostgREST's as a string.
export const errorMessage = ({ body, fallback }: ErrorMessageProps): string => {
  if (!isRecord(body)) return fallback
  if (isString(body.message)) return body.message
  if (isStringArray(body.message)) return body.message.join(' ')
  return fallback
}

// A response's JSON body, or null when it has none or it does not parse.
export const readJson = async (response: FetchResponse): Promise<unknown> => {
  try {
    return await response.json()
  } catch {
    return null
  }
}

export type Transport = ReturnType<typeof createTransport>

const CALL_KINDS = { api: 'api', media: 'media' } as const

const ACCEPTS = { json: CONTENT_TYPES.json, vtt: mimeEssence(CONTENT_TYPES.vtt) } as const

const REQUEST_FAILED = 'Request failed'

const NOT_UNDERSTOOD = 'The server sent a response this client does not understand.'

/**
 * Where the server's API is: an origin, '' for the page's own, or a getter read on every call,
 * for a client whose server can change while it is in use (the web's active server).
 */
export type BaseUrl = string | (() => string)

type CreateTransportProps = {
  baseUrl: BaseUrl
  fetch: FetchLike
  accessToken: () => string | null
}

/**
 * How every call reaches the server: the address under `baseUrl`, the
 * Bearer on the server's own API, the server's message when it says no, and
 * the guard a response must pass before a caller sees it.
 */
export const createTransport = ({ baseUrl, fetch, accessToken }: CreateTransportProps) => {
  const rootOf = (): string =>
    (typeof baseUrl === 'function' ? baseUrl() : baseUrl).replace(/(?<!\/)\/+$/, '')
  const url = (path: string): string => `${rootOf()}${path}`
  // Whether the API is the page's own `/api`, under no origin, rather than another server's.
  const isOwnSite = (): boolean => rootOf() === ''

  type MediaUrlProps = {
    path: string
    query: Record<string, string>
    access: TicketedOrigin | null
  }

  // A media path on the origin `access` names, with its ticket; on this server's own without.
  const mediaUrl = ({ path, query, access }: MediaUrlProps): string => {
    const ticketed = access === null ? query : { ...query, [MEDIA_TICKET_PARAM]: access.ticket }
    return `${access === null ? rootOf() : access.origin.url}${pathWithQuery({ path, query: ticketed })}`
  }

  /**
   * The server's own API, addressed by path under `baseUrl`, or a media address on
   * whatever origin it names, read as text.
   */
  type CallProps =
    | {
        kind: typeof CALL_KINDS.api
        path: string
        method: RouteMethod
        body: unknown
      }
    | { kind: typeof CALL_KINDS.media; href: string }

  // Calls the server, failing with its own message when it says no.
  const call = async (props: CallProps): Promise<FetchResponse> => {
    /**
     * Absolute media URLs are a separate trust boundary, even when their origin
     * happens to match the server. Only the generated API URL receives credentials.
     */
    const isApi = props.kind === CALL_KINDS.api
    const href = isApi ? url(props.path) : props.href
    const body = isApi ? props.body : undefined
    const token = isApi && props.path.startsWith(AUTH_API_PREFIX) ? accessToken() : null
    const accept = isApi ? ACCEPTS.json : ACCEPTS.vtt
    const response = await fetch(href, {
      method: isApi ? props.method : HTTP_METHODS.get,
      headers: {
        [HEADERS.accept]: accept,
        ...(body === undefined ? {} : { [HEADERS.contentType]: ACCEPTS.json }),
        ...(token === null ? {} : { [AUTH_HEADERS.authorization]: `${AUTH_SCHEME} ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!response.ok) {
      const responseBody = await readJson(response)
      throw new ApiError({
        status: response.status,
        message: errorMessage({
          body: responseBody,
          fallback: response.statusText === '' ? REQUEST_FAILED : response.statusText,
        }),
        refusal: isAuthRefusal(responseBody) ? responseBody : null,
        isServerUnreachable: isUnreachableAnswer({ status: response.status, body: responseBody }),
      })
    }
    return response
  }

  type SendProps = {
    path: string
    method?: RouteMethod
    body?: unknown
  }

  const send = async ({ path, method = HTTP_METHODS.get, body }: SendProps): Promise<unknown> => {
    const response = await call({ kind: CALL_KINDS.api, path, method, body })
    return response.status === HTTP_STATUSES.noContent ? null : readJson(response)
  }

  // A plain-text body, such as WebVTT.
  const sendForText = async (href: string): Promise<string> =>
    (await call({ kind: CALL_KINDS.media, href })).text()

  type AskMediaProps<T> = { href: string; guard: Guard<T> }

  // A JSON body from a media address, once its guard says it is what was asked for.
  const askMedia = async <T>({ href, guard }: AskMediaProps<T>): Promise<T> =>
    expect({ request: readJson(await call({ kind: CALL_KINDS.media, href })), guard })

  type ExpectProps<T> = {
    request: Promise<unknown>
    guard: Guard<T>
  }

  // An answer, its older server's gaps filled in, once `guard` says it is what was asked for.
  const expect = async <T>({ request, guard }: ExpectProps<T>): Promise<T> => {
    const value = decode({ guard, value: await request })
    if (!guard(value)) {
      throw new ApiError({ status: HTTP_STATUSES.badGateway, message: NOT_UNDERSTOOD })
    }
    return value
  }

  type CallRouteProps = {
    route: Route
    params: Record<string, string | number>
    query: Record<string, string>
    body: unknown
  }

  /**
   * Calls `route` with its placeholders filled and `query` after them, and answers what it
   * replied once its guard says it is what the route sends; nothing for a route that sends nothing.
   */
  const callRoute = async ({ route, params, query, body }: CallRouteProps): Promise<unknown> => {
    const request = send({
      path: pathWithQuery({ path: fillPath({ path: route.path, params }), query }),
      method: route.method,
      body,
    })
    if (route.reply === null) {
      await request
      return undefined
    }
    return expect({ request, guard: route.reply })
  }

  return { url, isOwnSite, mediaUrl, sendForText, askMedia, callRoute }
}
