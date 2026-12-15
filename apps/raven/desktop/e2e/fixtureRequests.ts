import type { IncomingMessage } from 'node:http'
import { MEDIA_TICKET_PARAM, SERVER_COOKIES } from '@raven/core'
import { FIXTURE_AUTH_PATHS } from '@raven/core/fixtureAuth'
import { ACCOUNT_TICKET_PREFIX, bearerOf } from '@/e2e/fixtureAuth'
import { parseJson, partsOf, URL_BASE } from '@/e2e/fixtureHttp'

export type FixtureRequest = {
  method: string
  // The path and query as sent, less any media ticket, whose value never reaches the log.
  path: string
  // Whether the query carried a media ticket in `t`.
  hasTicket: boolean
  // Whether that ticket was an account ticket.
  hasAccountTicket: boolean
  // Whether the request carried a Bearer token; the token never reaches the log.
  hasBearer: boolean
  hasUnlock: boolean
  hasAdmin: boolean
  hasOtherCookie: boolean
  range: string | null
  body: string | null
}

/**
 * What main's media fetches send, the relay's and the downloads': an account ticket and nothing
 * else, no Bearer and no cookie.
 */
export const isTicketOnly = ({
  hasAccountTicket,
  hasBearer,
  hasUnlock,
  hasAdmin,
  hasOtherCookie,
}: FixtureRequest): boolean =>
  hasAccountTicket && !hasBearer && !hasUnlock && !hasAdmin && !hasOtherCookie

// `METHOD path` for each request, never the bodies, which hold PINs and passwords.
export const routesOf = (requests: readonly FixtureRequest[]): string[] =>
  requests.map(({ method, path }) => `${method} ${path}`)

type RequestsToProps = {
  requests: readonly FixtureRequest[]
  method: string
  path: string
}

// The logged requests sent as `method` to exactly `path`, in order.
export const requestsTo = ({ requests, method, path }: RequestsToProps): FixtureRequest[] =>
  requests.filter((request) => request.method === method && request.path === path)

type BodiesSentToProps<T> = RequestsToProps & { guard: (value: unknown) => value is T }

// The bodies of the requests sent as `method` to `path` that `guard` accepts, in order.
export const bodiesSentTo = <T>({ guard, ...route }: BodiesSentToProps<T>): T[] =>
  requestsTo(route)
    .map(({ body }) => parseJson(body))
    .filter(guard)

const UNLOCK_COOKIE = SERVER_COOKIES.unlock
const ADMIN_COOKIE = SERVER_COOKIES.admin
const BODY_MAX_CHARS = 65_536

// The cookies a request carries, by name; values stay here and never reach a log.
export const cookiesOf = (request: IncomingMessage): ReadonlyMap<string, string> =>
  new Map(
    (request.headers.cookie ?? '')
      .split(';')
      .map((pair) => pair.trim())
      .filter((pair) => pair !== '')
      .map((pair): [string, string] => {
        const split = pair.indexOf('=')
        return split < 0 ? [pair, ''] : [pair.slice(0, split), pair.slice(split + 1)]
      }),
  )

export const readBody = (request: IncomingMessage): Promise<string | null> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => {
      chunks.push(chunk)
    })
    request.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').slice(0, BODY_MAX_CHARS)
      resolve(text === '' ? null : text)
    })
    request.on('error', reject)
  })

// A request's path for the log, its ticket left out, and whether it carried one and of which kind.
const withoutTicket = (
  url: string,
): { path: string; hasTicket: boolean; hasAccountTicket: boolean } => {
  if (!URL.canParse(url, URL_BASE)) return { path: url, hasTicket: false, hasAccountTicket: false }
  const parsed = new URL(url, URL_BASE)
  const ticket = parsed.searchParams.get(MEDIA_TICKET_PARAM)
  if (ticket === null) return { path: url, hasTicket: false, hasAccountTicket: false }
  parsed.searchParams.delete(MEDIA_TICKET_PARAM)
  return {
    path: `${parsed.pathname}${parsed.search}`,
    hasTicket: true,
    hasAccountTicket: ticket.startsWith(ACCOUNT_TICKET_PREFIX),
  }
}

type LogOfProps = { request: IncomingMessage; body: string | null }

// A request as the log keeps it: no cookie, ticket or token value, and no body sent to Auth.
export const logOf = ({ request, body }: LogOfProps): FixtureRequest => {
  const cookies = cookiesOf(request)
  return {
    method: request.method ?? '',
    ...withoutTicket(request.url ?? ''),
    hasBearer: bearerOf(request) !== null,
    hasUnlock: cookies.has(UNLOCK_COOKIE),
    hasAdmin: cookies.has(ADMIN_COOKIE),
    hasOtherCookie: Array.from(cookies.keys()).some(
      (name) => name !== UNLOCK_COOKIE && name !== ADMIN_COOKIE,
    ),
    range: request.headers.range ?? null,
    body: partsOf(request.url ?? '').pathname.startsWith(FIXTURE_AUTH_PATHS.prefix) ? null : body,
  }
}
