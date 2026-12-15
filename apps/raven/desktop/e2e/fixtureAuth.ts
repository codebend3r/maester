import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  type Account,
  ACCOUNT_RPC_PATH,
  AUTH_CONFIG_STATES,
  AUTH_COOKIE,
  AUTH_HEADERS,
  AUTH_PARAMS,
  AUTH_PATHS,
  AUTH_REFUSALS,
  AUTH_SCHEME,
  type AuthConfig,
  type AuthRefusal,
  cleanDeviceCode,
  DEVICE_SIGN_IN_ARGS,
  DEVICE_SIGN_IN_RPCS,
  MEDIA_TICKET_PARAM,
  MEMBER_STATUSES,
  PAGE_ORIGIN,
  SERVER_METHODS,
} from '@raven/core'
import { FIXTURE_AUTH_PATHS, createFixtureSessions } from '@raven/core/fixtureAuth'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import {
  allowCrossOrigin,
  fieldOf,
  partsOf,
  PREFLIGHT_METHOD,
  sendEmpty,
  sendJson,
} from '@/e2e/fixtureHttp'

export const FIXTURE_ACCOUNT_KINDS = { off: 'off', legacy: 'legacy', ready: 'ready' } as const

/**
 * The accounts as this server has them:
 * - `off`: a server with accounts off, answering `{ state: 'off' }` to `/api/auth/config`.
 * - `legacy`: a server older than the config route, answering 404 to it.
 * - `ready`: accounts on. The fixture's own origin is the Supabase URL and the web URL, a stub
 *   Auth sits at `/auth/v1`, and `FIXTURE_ACCOUNT` signs in as `status`. Its tickets live
 *   `ticketMs`, or until the JWT that asked for them ends, which is `jwtSeconds` after sign-in.
 */
export type FixtureAccounts =
  | { kind: typeof FIXTURE_ACCOUNT_KINDS.off }
  | { kind: typeof FIXTURE_ACCOUNT_KINDS.legacy }
  | {
      kind: typeof FIXTURE_ACCOUNT_KINDS.ready
      status: Account['status']
      ticketMs: number
      jwtSeconds: number
    }

// The one account a `ready` fixture signs in, the same the server's fixture signs in.
export const FIXTURE_ACCOUNT = FIXTURE_SERVER.accounts.user

export const ACCOUNT_TICKET_PREFIX = 'account.'
/**
 * The two database functions a signed-in page calls to sign a TV in: which device shows a code,
 * and the approval. They sit in the Supabase project, which the fixture's own origin stands in for.
 */
export const DEVICE_RPC_PATHS = {
  request: `${ACCOUNT_RPC_PATH}${DEVICE_SIGN_IN_RPCS.request}`,
  approve: `${ACCOUNT_RPC_PATH}${DEVICE_SIGN_IN_RPCS.approve}`,
} as const
const DEVICE_RPC_ROUTES: readonly string[] = Object.values(DEVICE_RPC_PATHS)
// As the server's `AccountTickets` caps them.
const MAX_TICKETS = 2048
export const MAX_ACCOUNT_TICKETS = 32

// A TV waiting to be signed in: the code on its screen and the name it gave itself.
export type WaitingDevice = { code: string; deviceName: string }

// A title's account ticket: valid for that title alone, until `expiresAt` in epoch milliseconds.
type AccountTicket = { mediaId: number; expiresAt: number }
// What a refused account request answers, in the shape `isAuthRefusal` accepts.
type Refusal = { status: number; reason: AuthRefusal['reason']; message: string }

// The status and message of each refusal, as the server's `authFailure` words them.
const REFUSALS = {
  [AUTH_REFUSALS.signedOut]: { status: 401, message: 'Sign in to continue.' },
  [AUTH_REFUSALS.pending]: { status: 403, message: 'Your account is awaiting approval.' },
  [AUTH_REFUSALS.revoked]: { status: 403, message: 'Your access has been removed.' },
  [AUTH_REFUSALS.suspended]: { status: 403, message: 'Your access is suspended.' },
  [AUTH_REFUSALS.notOwner]: { status: 403, message: 'Only the owner can manage accounts.' },
  [AUTH_REFUSALS.unavailable]: {
    status: 503,
    message: 'Account access is temporarily unavailable.',
  },
} as const satisfies Record<AuthRefusal['reason'], { status: number; message: string }>

const refusalFor = (reason: AuthRefusal['reason']): Refusal => ({ reason, ...REFUSALS[reason] })

const SIGNED_OUT = refusalFor(AUTH_REFUSALS.signedOut)

// The refusal a status stands for, or null when it is approved.
const refusalOfStatus = (member: Account['status']): Refusal | null => {
  switch (member) {
    case MEMBER_STATUSES.approved:
      return null
    case MEMBER_STATUSES.pending:
      return refusalFor(AUTH_REFUSALS.pending)
    case MEMBER_STATUSES.revoked:
      return refusalFor(AUTH_REFUSALS.revoked)
    case MEMBER_STATUSES.suspended:
      return refusalFor(AUTH_REFUSALS.suspended)
    default: {
      const unreachable: never = member
      return unreachable
    }
  }
}

// The bearer token a request carries, or null.
export const bearerOf = (request: IncomingMessage): string | null => {
  const header = request.headers[AUTH_HEADERS.authorization] ?? ''
  const prefix = `${AUTH_SCHEME} `
  return header.startsWith(prefix) ? header.slice(prefix.length) : null
}

// The account ticket a request's query carries in `t`, or null.
const accountTicketOf = (request: IncomingMessage): string | null => {
  const ticket = partsOf(request.url ?? '').query.get(MEDIA_TICKET_PARAM)
  return (ticket?.startsWith(ACCOUNT_TICKET_PREFIX) ?? false) ? ticket : null
}

// The path of the ticket route for one title, as the server's `AUTH_PATHS.ticket` names it.
const ticketRouteOf = (pathname: string): number | null => {
  const [head = '', tail = ''] = AUTH_PATHS.ticket.split(`:${AUTH_PARAMS.id}`)
  if (!pathname.startsWith(head) || !pathname.endsWith(tail)) return null
  const id = pathname.slice(head.length, pathname.length - tail.length)
  return /^\d+$/u.test(id) ? Number(id) : null
}

type SendRefusalProps = { response: ServerResponse; refusal: Refusal }

const sendRefusal = ({ response, refusal }: SendRefusalProps) =>
  sendJson({
    response,
    status: refusal.status,
    body: { reason: refusal.reason, message: refusal.message },
  })

// What an account ticket on a media plane request came to: none presented, passed, or refused and answered.
export const TICKET_CHECKS = { none: 'none', passed: 'passed', refused: 'refused' } as const

type TicketCheck = (typeof TICKET_CHECKS)[keyof typeof TICKET_CHECKS]

type IsHeldBackProps = {
  request: IncomingMessage
  response: ServerResponse
  missing: string
}

type CreateFixtureAuthProps = {
  accounts: FixtureAccounts
  // The fixture's own origin, which a `ready` config names as its Supabase and web URL.
  origin: () => string
  now: () => number
  hasTitle: (mediaId: number) => boolean
  // Answers for a title in the locked library this browser may not see; false when it may.
  isHeldBack: (input: IsHeldBackProps) => boolean
}

/**
 * The fixture's accounts: the config route, a stub Supabase Auth at `/auth/v1` that signs in
 * `FIXTURE_ACCOUNT`, `/api/me`, and the account tickets, minted and redeemed as the server does.
 */
export const createFixtureAuth = ({
  accounts,
  origin,
  now,
  hasTitle,
  isHeldBack,
}: CreateFixtureAuthProps) => {
  let issuedTickets: readonly string[] = []
  let status: Account['status'] =
    accounts.kind === FIXTURE_ACCOUNT_KINDS.ready ? accounts.status : MEMBER_STATUSES.approved
  const sessions = createFixtureSessions({
    user: FIXTURE_ACCOUNT,
    now,
    seconds: () => (accounts.kind === FIXTURE_ACCOUNT_KINDS.ready ? accounts.jwtSeconds : 0),
    randomBytes,
  })
  let accountTickets: ReadonlyMap<string, AccountTicket> = new Map()
  // Code to the name of the device showing it, until it is approved; a code is good for one approval.
  let waitingDevices: ReadonlyMap<string, string> = new Map()
  let approvedCodes: readonly string[] = []

  type RedeemProps = { ticket: string; mediaId: number }

  // As the media plane does: the ticket is this title's and unexpired, then the account is checked again.
  const redeem = ({ ticket, mediaId }: RedeemProps): Refusal | null => {
    const held = accountTickets.get(ticket)
    if (held === undefined || held.mediaId !== mediaId || now() >= held.expiresAt) return SIGNED_OUT
    return refusalOfStatus(status)
  }

  type AnswerTicketMintProps = {
    request: IncomingMessage
    response: ServerResponse
    mediaId: number
  }

  const answerTicketMint = ({ request, response, mediaId }: AnswerTicketMintProps) => {
    const token = bearerOf(request)
    if (accounts.kind !== FIXTURE_ACCOUNT_KINDS.ready) {
      return sendRefusal({ response, refusal: refusalFor(AUTH_REFUSALS.unavailable) })
    }
    if (!sessions.isLive(token)) return sendRefusal({ response, refusal: SIGNED_OUT })
    const refusal = refusalOfStatus(status)
    if (refusal !== null) return sendRefusal({ response, refusal })
    if (!hasTitle(mediaId)) {
      return sendJson({ response, status: 404, body: { message: `No media ${mediaId}` } })
    }
    if (isHeldBack({ request, response, missing: `No media ${mediaId}` })) return
    const expiresAt = Math.min(now() + accounts.ticketMs, sessions.endOf(token) ?? 0)
    if (expiresAt <= now()) return sendRefusal({ response, refusal: SIGNED_OUT })
    accountTickets = new Map([...accountTickets].filter(([, held]) => held.expiresAt > now()))
    // The fixture has the one account, so its live tickets are all of them.
    const live = accountTickets.size
    if (live >= MAX_TICKETS || live >= MAX_ACCOUNT_TICKETS) {
      return sendRefusal({ response, refusal: refusalFor(AUTH_REFUSALS.unavailable) })
    }
    const ticket = `${ACCOUNT_TICKET_PREFIX}${sessions.randomToken(24)}`
    accountTickets = new Map([...accountTickets, [ticket, { mediaId, expiresAt }]])
    issuedTickets = [...issuedTickets, ticket]
    sendJson({ response, status: 200, body: { ticket, expiresAt } })
  }

  type AnswerDeviceProps = {
    request: IncomingMessage
    response: ServerResponse
    pathname: string
    body: string | null
  }

  /**
   * The device sign-in functions, as the database answers a signed-in account: the name of the
   * device showing a code, null for a code no device waits on, and whether an approval took.
   */
  const answerDevice = ({ request, response, pathname, body }: AnswerDeviceProps) => {
    if (!sessions.isLive(bearerOf(request))) return sendRefusal({ response, refusal: SIGNED_OUT })
    const code = cleanDeviceCode(fieldOf({ body, name: DEVICE_SIGN_IN_ARGS.code }) ?? '')
    const deviceName = code === null ? null : (waitingDevices.get(code) ?? null)
    if (pathname === DEVICE_RPC_PATHS.request) {
      return sendJson({ response, status: 200, body: deviceName })
    }
    if (code === null || deviceName === null) {
      return sendJson({ response, status: 200, body: false })
    }
    waitingDevices = new Map([...waitingDevices].filter(([waiting]) => waiting !== code))
    approvedCodes = [...approvedCodes, code]
    return sendJson({ response, status: 200, body: true })
  }

  // What the config route answers; null for a server too old to have the route.
  const authConfig = (): AuthConfig | null => {
    switch (accounts.kind) {
      case FIXTURE_ACCOUNT_KINDS.ready:
        return {
          state: AUTH_CONFIG_STATES.ready,
          supabaseUrl: origin(),
          publishableKey: FIXTURE_SERVER.accounts.publishableKey,
          webUrl: origin(),
          cookieName: AUTH_COOKIE,
        }
      case FIXTURE_ACCOUNT_KINDS.off:
        return { state: AUTH_CONFIG_STATES.off }
      case FIXTURE_ACCOUNT_KINDS.legacy:
        return null
      default: {
        const unreachable: never = accounts
        return unreachable
      }
    }
  }

  type AnswerAccountsProps = {
    request: IncomingMessage
    response: ServerResponse
    body: string | null
  }

  /**
   * The routes accounts add, which the pre-accounts server did not have: the config, the stub
   * Auth, the account and the ticket. False for a request they do not answer.
   */
  const answerAccounts = ({ request, response, body }: AnswerAccountsProps): boolean => {
    const { pathname, query } = partsOf(request.url ?? '')
    const method = request.method ?? ''
    const config = authConfig()
    if (method === SERVER_METHODS.get && pathname === AUTH_PATHS.config && config !== null) {
      sendJson({ response, status: 200, body: config })
      return true
    }
    if (accounts.kind !== FIXTURE_ACCOUNT_KINDS.ready) {
      const mintId = method === SERVER_METHODS.post ? ticketRouteOf(pathname) : null
      if (mintId === null) return false
      answerTicketMint({ request, response, mediaId: mintId })
      return true
    }
    // Raven's page signs in here from its own origin, as it does at Supabase.
    if (pathname.startsWith(FIXTURE_AUTH_PATHS.prefix))
      allowCrossOrigin({ response, origin: PAGE_ORIGIN })
    if (method === PREFLIGHT_METHOD && pathname.startsWith(FIXTURE_AUTH_PATHS.prefix)) {
      sendEmpty({ response, status: 204 })
      return true
    }
    if (DEVICE_RPC_ROUTES.includes(pathname)) {
      allowCrossOrigin({ response, origin: PAGE_ORIGIN })
      if (method === PREFLIGHT_METHOD) {
        sendEmpty({ response, status: 204 })
        return true
      }
      if (method !== SERVER_METHODS.post) return false
      answerDevice({ request, response, pathname, body })
      return true
    }
    if (method === SERVER_METHODS.post && pathname === FIXTURE_AUTH_PATHS.token) {
      sendJson({ response, ...sessions.answerToken({ query, body }) })
      return true
    }
    if (method === SERVER_METHODS.post && pathname === FIXTURE_AUTH_PATHS.logout) {
      sendEmpty({ response, status: sessions.signOut(bearerOf(request)).status })
      return true
    }
    if (method === SERVER_METHODS.get && pathname === AUTH_PATHS.me) {
      if (!sessions.isLive(bearerOf(request))) {
        sendRefusal({ response, refusal: SIGNED_OUT })
        return true
      }
      const account: Account = {
        id: FIXTURE_ACCOUNT.id,
        email: FIXTURE_ACCOUNT.email,
        status,
        isOwner: false,
      }
      sendJson({ response, status: 200, body: account })
      return true
    }
    const mediaId = method === SERVER_METHODS.post ? ticketRouteOf(pathname) : null
    if (mediaId === null) return false
    answerTicketMint({ request, response, mediaId })
    return true
  }

  type CheckTicketProps = {
    request: IncomingMessage
    response: ServerResponse
    mediaId: number
  }

  // An account ticket on a media plane request, redeemed as the server's media plane does.
  const checkTicket = ({ request, response, mediaId }: CheckTicketProps): TicketCheck => {
    const presented =
      accounts.kind === FIXTURE_ACCOUNT_KINDS.ready ? accountTicketOf(request) : null
    if (presented === null) return TICKET_CHECKS.none
    const refusal = redeem({ ticket: presented, mediaId })
    if (refusal === null) return TICKET_CHECKS.passed
    sendRefusal({ response, refusal })
    return TICKET_CHECKS.refused
  }

  return {
    answerAccounts,
    checkTicket,
    issuedTokens: () => [...sessions.minted(), ...issuedTickets],
    showDeviceCode: ({ code, deviceName }: WaitingDevice) => {
      waitingDevices = new Map([...waitingDevices, [code, deviceName]])
    },
    approvedDeviceCodes: () => approvedCodes,
    setStatus: (next: Account['status']) => {
      if (accounts.kind !== FIXTURE_ACCOUNT_KINDS.ready) {
        throw new Error('The fixture has no account whose status could change')
      }
      status = next
    },
  }
}
