import { AUTH_HEADERS, AUTH_SCHEME, SERVER_METHODS } from '@raven/core'
import { accountIdOfToken } from '@/main/accounts/tokenAccount'
import { SERVER_NAME } from '@/main/desktopConfig'
import { quietly } from '@/main/log/quietly'
import type { ServerInUse } from '@/main/servers/activeServer'
import {
  CALL_NAMES,
  isWrite,
  matchCall,
  requestFor,
  type AllowedCall,
  type ServerMethod,
} from '@/main/servers/allowlist'
import { OVERFLOWS, readCapped } from '@/main/servers/cappedBody'
import { HEADERS, CONTENT_TYPES } from '@shared/http'

export const CALL_TIMEOUT_MS = 10_000
export const MAX_REPLY_CHARS = 1_048_576
/**
 * `getSagas` answers every saga of a library with a whole `MediaItem` per movie, and `getPlaylist`
 * a whole `Track` per track of up to 5000, so they read past the usual cap.
 */
export const MAX_LONG_REPLY_CHARS = 8 * 1_048_576

const LONG_REPLY_CALLS: ReadonlySet<AllowedCall['name']> = new Set([
  CALL_NAMES.getSagas,
  CALL_NAMES.getPlaylist,
])
export const MAX_IN_FLIGHT = 6
// Slots past `MAX_IN_FLIGHT` that only a `PUT` or `POST` may take, so reads never starve a save or a ticket.
export const WRITE_RESERVE = 2

export const CALL_MESSAGES = {
  offList: 'Raven does not make that call.',
  unreachable: `Raven could not reach ${SERVER_NAME}.`,
  tooBig: `${SERVER_NAME} sent more than Raven reads.`,
  busy: `Raven is still waiting on ${SERVER_NAME}.`,
  otherAccount: `Raven is signed in to ${SERVER_NAME} as someone else now.`,
} as const

type ServerFetchProps = {
  url: string
  method: ServerMethod
  headers: Record<string, string>
  body: string | null
  timeoutMs: number
}

type TextProps = { maxChars: number }

export type ServerFetch = (
  input: ServerFetchProps,
) => Promise<{ status: number; text: (input: TextProps) => Promise<string> }>

// A call refused because the server already has every slot in flight; it is worth asking again.
type BusyRefusal = { ok: false; message: string; isBusy: true }

export type ServerCallResult =
  | { ok: true; status: number; body: string }
  | { ok: false; message: string }
  | BusyRefusal

export const isBusyRefusal = (result: ServerCallResult): result is BusyRefusal =>
  !result.ok && 'isBusy' in result && result.isBusy

type CallProps = {
  call: AllowedCall
  accountId?: string | null
}

export type ServerCalls = {
  /**
   * `accountId`, when given, is the only account the call may go out as: one whose token names
   * another account, or no token, sends nothing.
   */
  call: (input: CallProps) => Promise<ServerCallResult>
  /**
   * The headers a call carries: the page's Bearer and its library PIN unlock, each when held, for
   * a fetch of the server in use that is not a call, such as a video's thumbnail, which no
   * capability address opens.
   */
  credentials: () => Promise<Record<string, string>>
  hasPendingWrites: () => boolean
  settleWrites: () => Promise<void>
}

/**
 * A `ServerFetch` over `net.fetch`: no cookie from any jar goes along, only the headers the call
 * names, a redirect fails the call rather than carrying them to wherever it points, and a call
 * that never answers is cut off.
 */
export const fetchThrough =
  (fetch: (url: string, init: RequestInit) => Promise<Response>): ServerFetch =>
  async ({ url, method, headers, body, timeoutMs }) => {
    const response = await fetch(url, {
      method,
      headers,
      ...(body === null ? {} : { body }),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      credentials: 'omit',
    })
    const stream = response.body
    return {
      status: response.status,
      // Read one chunk past `maxChars`, so the call can tell a reply that ran over.
      text: ({ maxChars }) =>
        readCapped({ body: stream, maxChars, onOverflow: OVERFLOWS.truncate }),
    }
  }

type HeadersForProps = {
  body: string | null
  token: string | null
  unlock: string | null
}

type CredentialsForProps = Pick<HeadersForProps, 'token' | 'unlock'>

const credentialsFor = ({ token, unlock }: CredentialsForProps): Record<string, string> => ({
  ...(token === null ? {} : { [AUTH_HEADERS.authorization]: `${AUTH_SCHEME} ${token}` }),
  ...(unlock === null ? {} : { [AUTH_HEADERS.cookie]: unlock }),
})

const headersFor = ({ body, token, unlock }: HeadersForProps): Record<string, string> => ({
  [HEADERS.accept]: CONTENT_TYPES.json,
  ...(body === null ? {} : { [HEADERS.contentType]: CONTENT_TYPES.json }),
  ...credentialsFor({ token, unlock }),
})

// How many characters of a call's reply main reads.
export const replyCapFor = (call: AllowedCall): number =>
  LONG_REPLY_CALLS.has(call.name) ? MAX_LONG_REPLY_CHARS : MAX_REPLY_CHARS

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : 'unknown')

const LOG_TEXT_MAX = 200

/**
 * Controls, format characters (bidi overrides, zero widths), line and paragraph
 * separators and lone surrogates could break a log line or disguise it.
 */
const UNPRINTABLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu

// Text fit for one log line: unprintable characters escaped, the length bounded.
export const loggable = (text: string): string =>
  text
    .slice(0, LOG_TEXT_MAX)
    .replace(UNPRINTABLE, (char) => `\\u{${(char.codePointAt(0) ?? 0).toString(16)}}`)

// The call as `matchCall` reads its own request back, or null when it does not survive that.
const rematch = (call: AllowedCall): AllowedCall | null => {
  try {
    return matchCall(requestFor(call))
  } catch {
    return null
  }
}

type CreateServerCallsProps = {
  // The server in use, read as each call starts, so a call goes whole to the server it began on.
  server: Pick<ServerInUse, 'current'>
  fetch: ServerFetch
  // The access token to send to the server: the page's, or null while it is signed out.
  authorize: () => string | null
  // The `Cookie` header with the page's unlock for the server, or null when it holds none.
  unlockOf: () => Promise<string | null>
  warn: (message: string) => void
}

const slotsFor = (call: AllowedCall): number =>
  requestFor(call).method === SERVER_METHODS.get ? MAX_IN_FLIGHT : MAX_IN_FLIGHT + WRITE_RESERVE

/**
 * Runs allowlisted calls against the server. Every URL is its stored origin plus the path
 * `requestFor` builds, and each carries the page's access token as its Bearer when there is one,
 * and the page's library PIN unlock as its cookie when the page holds one.
 */
export const createServerCalls = ({
  server,
  fetch,
  authorize,
  unlockOf,
  warn,
}: CreateServerCallsProps): ServerCalls => {
  // A log line never fails a call: the call has already been answered or refused.
  const safeWarn = quietly(warn)

  let inFlight = 0
  let writes: ReadonlySet<Promise<void>> = new Set()

  // One request to the server, in one of its slots.
  const attempt = async ({ call, token, origin }: RequestProps): Promise<ServerCallResult> => {
    if (inFlight >= slotsFor(call)) return { ok: false, message: CALL_MESSAGES.busy, isBusy: true }
    inFlight += 1
    try {
      return await request({ call, token, origin })
    } finally {
      inFlight -= 1
    }
  }

  type RequestProps = {
    call: AllowedCall
    token: string | null
    origin: string
  }

  const request = async ({ call, token, origin }: RequestProps): Promise<ServerCallResult> => {
    const { method, path, body } = requestFor(call)
    const maxChars = replyCapFor(call)
    try {
      const unlock = await unlockOf()
      const reply = await fetch({
        url: `${origin}${path}`,
        method,
        headers: headersFor({ body, token, unlock }),
        body,
        timeoutMs: CALL_TIMEOUT_MS,
      })
      const text = await reply.text({ maxChars })
      if (text.length > maxChars) {
        safeWarn(`${SERVER_NAME} sent too much for ${method} ${path}`)
        return { ok: false, message: CALL_MESSAGES.tooBig }
      }
      return { ok: true, status: reply.status, body: text }
    } catch (error) {
      safeWarn(`${method} ${path} to ${SERVER_NAME} failed: ${loggable(reasonOf(error))}`)
      return { ok: false, message: CALL_MESSAGES.unreachable }
    }
  }

  type SendProps = {
    call: AllowedCall
    accountId: string | null
  }

  /**
   * Checked against the token's own account, so a call that belongs to one account never goes
   * out under another's token, or under none.
   */
  const send = ({ call, accountId }: SendProps): Promise<ServerCallResult> => {
    const token = authorize()
    const isAs = accountId === null || (token !== null && accountIdOfToken(token) === accountId)
    if (!isAs) return Promise.resolve({ ok: false, message: CALL_MESSAGES.otherAccount })
    return attempt({ call, token, origin: server.current().origin })
  }

  type TrackedProps = {
    task: Promise<ServerCallResult>
  }

  const tracked = async ({ task }: TrackedProps): Promise<ServerCallResult> => {
    const settled = task.then(
      () => undefined,
      () => undefined,
    )
    writes = new Set([...writes, settled])
    try {
      return await task
    } finally {
      writes = new Set([...writes].filter((write) => write !== settled))
    }
  }

  /**
   * Main's own calls, from fields it narrowed itself. The call is still matched again, so a
   * value that slipped past the types (a string `mediaId`) never reaches a path.
   */
  const call: ServerCalls['call'] = async ({ call: given, accountId = null }) => {
    const allowed = rematch(given)
    if (allowed === null) {
      safeWarn('refused a call main built off the allowlist')
      return { ok: false, message: CALL_MESSAGES.offList }
    }
    const task = send({ call: allowed, accountId })
    return isWrite(allowed) ? tracked({ task }) : task
  }

  const credentials: ServerCalls['credentials'] = async () =>
    credentialsFor({ token: authorize(), unlock: await unlockOf() })

  return {
    call,
    credentials,
    hasPendingWrites: () => writes.size > 0,
    settleWrites: async () => {
      await Promise.all(writes)
    },
  }
}
