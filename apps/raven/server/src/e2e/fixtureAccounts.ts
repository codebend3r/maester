import { randomBytes, randomInt } from 'node:crypto'
import { text } from 'node:stream/consumers'
import {
  ACCOUNT_REST_PATH,
  ACCOUNT_RPC_PATH,
  ACCOUNT_RPCS,
  AUTH_CONFIG_STATES,
  AUTH_COOKIE,
  AUTH_PATHS,
  AUTH_REFUSALS,
  type Account,
  type AuthConfig,
  DEVICE_CLAIM_STATUSES,
  DEVICE_SIGN_IN_ARGS,
  DEVICE_SIGN_IN_FUNCTION_PATH,
  DEVICE_SIGN_IN_RPCS,
  type DeviceClaim,
  MEMBER_STATUSES,
  cleanDeviceCode,
  isRecord,
  isString,
} from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import {
  CACHE_POLICIES,
  CONTENT_TYPES,
  HEADERS,
  HTTP_METHODS,
  HTTP_STATUSES,
  bearerToken,
} from '@shared/server'
import type { FastifyInstance } from 'fastify'

const { user, publishableKey, paths, params } = FIXTURE_SERVER.accounts

// Supabase's own routes, as the apps call them under the project's address.
export const SUPABASE_PATHS = {
  auth: '/auth/v1/',
  token: '/auth/v1/token',
  user: '/auth/v1/user',
  logout: '/auth/v1/logout',
  functions: '/functions/v1/',
  claim: DEVICE_SIGN_IN_FUNCTION_PATH,
} as const

// The suite's own routes, `FIXTURE_SERVER.accounts.paths`, which only a test calls.
const SUITE_PATHS: ReadonlySet<string> = new Set(Object.values(paths))

// Every route under these is the stand-in's own, never the server's.
const OWN_PREFIXES = [SUPABASE_PATHS.auth, SUPABASE_PATHS.functions, ACCOUNT_REST_PATH] as const

export const GRANT_PARAM = 'grant_type'
export const GRANTS = { password: 'password', refresh: 'refresh_token' } as const

// The fields the apps send, as Supabase Auth and the Edge Function name them.
export const FIELDS = {
  email: 'email',
  password: 'password',
  refreshToken: 'refresh_token',
  deviceCode: 'deviceCode',
} as const

// The `error_code` Supabase Auth answers a refused sign in or refresh with.
const AUTH_ERROR_CODES = {
  invalidCredentials: 'invalid_credentials',
  refreshTokenNotFound: 'refresh_token_not_found',
} as const

// What Supabase Auth names in a session and its JWT.
const SESSION_NAMES = {
  audience: 'authenticated',
  tokenType: 'bearer',
  algorithm: 'ES256',
  type: 'JWT',
} as const

const MS_PER_SECOND = 1000
// How long an access token lasts, as the cloud project's does.
const SESSION_SECONDS = 3600
// How long a code stands, as the `device_sign_ins` migration has it.
const CODE_SECONDS = 600
// The database says five; a suite's TV asks sooner, so a flow never waits on the clock.
const POLL_SECONDS = 2

// The letters and length of a user code, as core's `cleanDeviceCode` takes one.
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'
const CODE_LENGTH = 8

const SIGN_IN_STATUSES = { pending: 'pending', approved: 'approved' } as const

// A sign-in a TV started: the secret it asks with, the code it shows, and where it stands.
type SignIn = {
  deviceCode: string
  userCode: string
  deviceName: string
  status: (typeof SIGN_IN_STATUSES)[keyof typeof SIGN_IN_STATUSES]
  expiresAt: number
}

// A request as the stand-in reads one; `body` is null for none.
export type FixtureAsk = {
  method: string
  pathname: string
  query: URLSearchParams
  // The `Authorization` header's token, or null.
  bearer: string | null
  body: string | null
  // The origin the caller reached the fixture at, which a `ready` config names as the project's.
  origin: string
  // The fixture server's own id, as its real config route says it.
  serverId: string
}

// What says whether a request is the stand-in's, before its body is read.
type FixtureAskHead = Pick<FixtureAsk, 'method' | 'pathname' | 'bearer'>

export type FixtureAnswer = { status: number; body: unknown }

// How the stand-in answers one of its routes.
type Answerer = (ask: FixtureAsk) => FixtureAnswer

type RouteOfProps = Pick<FixtureAsk, 'method' | 'pathname'>

// A route's key in the stand-in's table: its method and its path.
const routeOf = ({ method, pathname }: RouteOfProps): string => `${method} ${pathname}`

const answerOf = (body: unknown): FixtureAnswer => ({ status: HTTP_STATUSES.ok, body })

const MISSING: FixtureAnswer = {
  status: HTTP_STATUSES.notFound,
  body: { message: 'The fixture has no such route.' },
}

const SIGNED_OUT: FixtureAnswer = {
  status: HTTP_STATUSES.unauthorized,
  body: { reason: AUTH_REFUSALS.signedOut, message: 'Sign in to continue.' },
}

// PostgREST's refusal of a token it does not know.
const BAD_TOKEN: FixtureAnswer = {
  status: HTTP_STATUSES.unauthorized,
  body: { message: 'JWT expired' },
}

// Supabase Auth's refusals of a sign in and of a refresh.
const BAD_CREDENTIALS: FixtureAnswer = {
  status: HTTP_STATUSES.badRequest,
  body: { error_code: AUTH_ERROR_CODES.invalidCredentials, msg: 'Invalid login credentials' },
}

const BAD_REFRESH: FixtureAnswer = {
  status: HTTP_STATUSES.badRequest,
  body: { error_code: AUTH_ERROR_CODES.refreshTokenNotFound, msg: 'Invalid Refresh Token' },
}

// A sign out's answer, which has no body.
const SIGNED_OUT_NOW: FixtureAnswer = { status: HTTP_STATUSES.noContent, body: null }

const ACCOUNT: Account = {
  id: user.id,
  email: user.email,
  status: MEMBER_STATUSES.approved,
  isOwner: false,
}

// The account as Supabase Auth names its user.
const AUTH_USER = {
  id: user.id,
  aud: SESSION_NAMES.audience,
  email: user.email,
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-10-18T00:00:00Z',
}

// The Edge Function's answers to a TV whose code is gone, and to one whose code nobody approved yet.
const GONE_CLAIM: DeviceClaim = { status: DEVICE_CLAIM_STATUSES.gone }
const PENDING_CLAIM: DeviceClaim = { status: DEVICE_CLAIM_STATUSES.pending }

// The name a suite's waiting code goes under when the suite names no device.
const FIXTURE_TV = 'Fixture TV'

const base64urlJson = (value: unknown): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url')

type FieldOfProps = { body: string | null; name: string }

// A string field of a JSON body, or null for no body, no JSON or no such field.
const fieldOf = ({ body, name }: FieldOfProps): string | null => {
  try {
    const value: unknown = JSON.parse(body ?? 'null')
    const field = isRecord(value) ? value[name] : null
    return isString(field) ? field : null
  } catch {
    return null
  }
}

const randomCode = (): string =>
  Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('')

type CreateFixtureAccountsProps = { now: () => number }

type StartProps = { deviceName: string; userCode: string }

type CodeProps = { code: string | null }

// How the stand-in answers one of the database's functions a signed-in caller may call.
type RpcAnswerer = (props: CodeProps) => FixtureAnswer

type OfferProps = { isOffered: boolean }

/**
 * The fixture's stand-in Supabase project, for the suites that sign in and approve a TV's code:
 * Auth's password sign-in, refresh, user and sign out for `FIXTURE_SERVER.accounts.user`, the
 * account's reads through PostgREST (it keeps no rows, so each is empty), the three device
 * sign-in functions and the `device-sign-in` Edge Function's claim, as `@raven/supabase` has
 * them, and the suite's own routes, `FIXTURE_SERVER.accounts.paths`. It also answers the fixture
 * server's `/api/me` for a caller it signed in, and its `/api/auth/config` as a server with
 * accounts on once a suite asks (`offer`), since the real server, accountless, enforces nothing
 * and names no project. Until then, and for every caller with no token, the fixture answers as
 * it always has.
 */
export const createFixtureAccounts = ({ now }: CreateFixtureAccountsProps) => {
  let isOffered = false
  // Access token to the epoch milliseconds it ends.
  let sessions: ReadonlyMap<string, number> = new Map()
  // Refresh token to the access token of its session; a rotation or a sign out removes it.
  let refreshes: ReadonlyMap<string, string> = new Map()
  let signIns: readonly SignIn[] = []

  const isLive = (token: string | null): boolean => {
    const end = token === null ? undefined : sessions.get(token)
    return end !== undefined && now() < end
  }

  // A new session of the account's, kept, as Supabase Auth answers a sign in with one.
  const startSession = () => {
    const endMs = now() + SESSION_SECONDS * MS_PER_SECOND
    const expiresAt = Math.floor(endMs / MS_PER_SECOND)
    const access = [
      base64urlJson({ alg: SESSION_NAMES.algorithm, typ: SESSION_NAMES.type }),
      base64urlJson({
        sub: user.id,
        aud: SESSION_NAMES.audience,
        exp: expiresAt,
        jti: randomBytes(12).toString('base64url'),
      }),
      randomBytes(16).toString('base64url'),
    ].join('.')
    const refresh = randomBytes(12).toString('base64url')
    sessions = new Map([...sessions, [access, endMs]])
    refreshes = new Map([...refreshes, [refresh, access]])
    return { access, refresh, expiresAt }
  }

  // A session in Supabase Auth's names, as supabase-js and the device app read it.
  const tokenAnswer = (): FixtureAnswer => {
    const { access, refresh, expiresAt } = startSession()
    return answerOf({
      access_token: access,
      token_type: SESSION_NAMES.tokenType,
      expires_in: SESSION_SECONDS,
      expires_at: expiresAt,
      refresh_token: refresh,
      user: AUTH_USER,
    })
  }

  const answerToken = ({ query, body }: FixtureAsk): FixtureAnswer => {
    const grant = query.get(GRANT_PARAM)
    if (grant === GRANTS.password) {
      const isRight =
        fieldOf({ body, name: FIELDS.email }) === user.email &&
        fieldOf({ body, name: FIELDS.password }) === user.password
      return isRight ? tokenAnswer() : BAD_CREDENTIALS
    }
    if (grant !== GRANTS.refresh) return MISSING
    const spent = fieldOf({ body, name: FIELDS.refreshToken }) ?? ''
    if (!refreshes.has(spent)) return BAD_REFRESH
    refreshes = new Map([...refreshes].filter(([token]) => token !== spent))
    return tokenAnswer()
  }

  const answerLogout = ({ bearer }: FixtureAsk): FixtureAnswer => {
    sessions = new Map([...sessions].filter(([access]) => access !== bearer))
    refreshes = new Map([...refreshes].filter(([, access]) => access !== bearer))
    return SIGNED_OUT_NOW
  }

  // The sign-ins still standing: a code past its time is gone, as the database deletes it.
  const standing = (): readonly SignIn[] => signIns.filter(({ expiresAt }) => now() < expiresAt)

  // The sign-in waiting under a typed or scanned code, or undefined.
  const waitingUnder = ({ code }: CodeProps): SignIn | undefined => {
    const cleaned = cleanDeviceCode(code ?? '')
    return standing().find(
      ({ userCode, status }) => userCode === cleaned && status === SIGN_IN_STATUSES.pending,
    )
  }

  // Starts a sign-in, in place of any under the same code, and answers the database's row for it.
  const start = ({ deviceName, userCode }: StartProps) => {
    const started: SignIn = {
      deviceCode: randomBytes(32).toString('hex'),
      userCode,
      deviceName,
      status: SIGN_IN_STATUSES.pending,
      expiresAt: now() + CODE_SECONDS * MS_PER_SECOND,
    }
    signIns = [...standing().filter((each) => each.userCode !== userCode), started]
    return {
      device_code: started.deviceCode,
      user_code: started.userCode,
      expires_in: CODE_SECONDS,
      poll_interval: POLL_SECONDS,
    }
  }

  // Approves the sign-in waiting under a code; false when none is, as the database answers.
  const approve = ({ code }: CodeProps): boolean => {
    const waiting = waitingUnder({ code })
    if (waiting === undefined) return false
    signIns = signIns.map((each) =>
      each === waiting ? { ...each, status: SIGN_IN_STATUSES.approved } : each,
    )
    return true
  }

  // The Edge Function's answer to a waiting TV: an approved code is spent by the claim that takes it.
  const answerClaim = ({ body }: FixtureAsk): FixtureAnswer => {
    const deviceCode = fieldOf({ body, name: FIELDS.deviceCode })
    const asked = standing().find((each) => each.deviceCode === deviceCode)
    if (asked === undefined) return answerOf(GONE_CLAIM)
    if (asked.status === SIGN_IN_STATUSES.pending) return answerOf(PENDING_CLAIM)
    signIns = signIns.filter((each) => each !== asked)
    const { access, refresh } = startSession()
    const approved: DeviceClaim = {
      status: DEVICE_CLAIM_STATUSES.approved,
      session: {
        accessToken: access,
        refreshToken: refresh,
        expiresIn: SESSION_SECONDS,
        userId: user.id,
        email: user.email,
      },
    }
    return answerOf(approved)
  }

  // The database's functions an approver calls, by name, each for a signed-in caller only.
  const signedInRpcs = new Map<string, RpcAnswerer>([
    [
      DEVICE_SIGN_IN_RPCS.request,
      ({ code }) => answerOf(waitingUnder({ code })?.deviceName ?? null),
    ],
    [DEVICE_SIGN_IN_RPCS.approve, ({ code }) => answerOf(approve({ code }))],
    [ACCOUNT_RPCS.pinsAreCustom, () => answerOf(false)],
  ])

  // The database's functions, as PostgREST answers each call: a TV starts a sign-in signed out.
  const answerRpc = ({ pathname, body, bearer }: FixtureAsk): FixtureAnswer => {
    const name = pathname.slice(ACCOUNT_RPC_PATH.length)
    if (name === DEVICE_SIGN_IN_RPCS.start) {
      const deviceName = fieldOf({ body, name: DEVICE_SIGN_IN_ARGS.deviceName }) ?? ''
      return answerOf([start({ deviceName, userCode: randomCode() })])
    }
    if (!isLive(bearer)) return BAD_TOKEN
    const rpc = signedInRpcs.get(name)
    if (rpc === undefined) return MISSING
    return rpc({ code: fieldOf({ body, name: DEVICE_SIGN_IN_ARGS.code }) })
  }

  // Forgets every session and code, and offers the account or stops offering it.
  const offer = (next: OfferProps): FixtureAnswer => {
    sessions = new Map()
    refreshes = new Map()
    signIns = []
    isOffered = next.isOffered
    return answerOf({ isOffered })
  }

  // A code a suite seeds, as a TV would start it, under the code and device the suite names.
  const answerPending = ({ query }: FixtureAsk): FixtureAnswer => {
    const userCode = cleanDeviceCode(query.get(params.code) ?? '') ?? randomCode()
    const row = start({ deviceName: query.get(params.device) ?? FIXTURE_TV, userCode })
    return answerOf({ deviceCode: row.device_code, userCode: row.user_code })
  }

  const readyConfig = ({ origin, serverId }: FixtureAsk): AuthConfig => ({
    state: AUTH_CONFIG_STATES.ready,
    supabaseUrl: origin,
    publishableKey,
    webUrl: origin,
    cookieName: AUTH_COOKIE,
    serverId,
  })

  const { get, post } = HTTP_METHODS
  // Every route the stand-in answers by its exact method and path.
  const routes = new Map<string, Answerer>([
    [routeOf({ method: get, pathname: AUTH_PATHS.config }), (ask) => answerOf(readyConfig(ask))],
    [
      routeOf({ method: get, pathname: AUTH_PATHS.me }),
      ({ bearer }) => (isLive(bearer) ? answerOf(ACCOUNT) : SIGNED_OUT),
    ],
    [
      routeOf({ method: get, pathname: SUPABASE_PATHS.user }),
      ({ bearer }) => (isLive(bearer) ? answerOf(AUTH_USER) : BAD_TOKEN),
    ],
    [routeOf({ method: post, pathname: SUPABASE_PATHS.token }), answerToken],
    [routeOf({ method: post, pathname: SUPABASE_PATHS.logout }), answerLogout],
    [routeOf({ method: post, pathname: SUPABASE_PATHS.claim }), answerClaim],
    [routeOf({ method: post, pathname: paths.offer }), () => offer({ isOffered: true })],
    [routeOf({ method: post, pathname: paths.reset }), () => offer({ isOffered: false })],
    [routeOf({ method: post, pathname: paths.pending }), answerPending],
    [
      routeOf({ method: post, pathname: paths.approve }),
      ({ query }) => answerOf({ isApproved: approve({ code: query.get(params.code) }) }),
    ],
  ])

  // Whether a request is the stand-in's to answer; anything else is the fixture server's own.
  const isOwn = ({ method, pathname, bearer }: FixtureAskHead): boolean => {
    if (SUITE_PATHS.has(pathname) || OWN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      return true
    }
    if (method !== get) return false
    if (pathname === AUTH_PATHS.config) return isOffered
    return pathname === AUTH_PATHS.me && bearer !== null
  }

  const answer = (ask: FixtureAsk): FixtureAnswer => {
    const { method, pathname } = ask
    const route = routes.get(routeOf(ask))
    if (route !== undefined) return route(ask)
    // The account keeps no servers, names, pins, preferences or profile: every read is empty.
    if (method === get && pathname.startsWith(ACCOUNT_REST_PATH)) return answerOf([])
    if (method === post && pathname.startsWith(ACCOUNT_RPC_PATH)) return answerRpc(ask)
    return MISSING
  }

  return { isOwn, answer }
}

// Only parses a request's own path and query; nothing is ever fetched from it.
const URL_BASE = 'http://fixture.invalid'

type RegisterFixtureAccountsProps = {
  instance: FastifyInstance
  // The fixture server's own id, read once it has started.
  serverId: () => string
}

/**
 * Puts the stand-in in front of the fixture server's routes, before the server starts: a request
 * that is the stand-in's is answered here, its body read off the socket since no route of the
 * server's parses it, and every other goes on to the server untouched.
 */
export const registerFixtureAccounts = ({
  instance,
  serverId,
}: RegisterFixtureAccountsProps): void => {
  const accounts = createFixtureAccounts({ now: Date.now })
  instance.addHook('onRequest', async (request, reply) => {
    const { pathname, searchParams } = new URL(request.url, URL_BASE)
    const { method } = request
    const bearer = bearerToken({ header: request.headers.authorization })
    if (!accounts.isOwn({ method, pathname, bearer })) return undefined
    const body = method === HTTP_METHODS.get ? null : await text(request.raw)
    const answered = accounts.answer({
      method,
      pathname,
      query: searchParams,
      bearer,
      body,
      origin: `${request.protocol}://${request.host}`,
      serverId: serverId(),
    })
    reply.code(answered.status).header(HEADERS.cacheControl, CACHE_POLICIES.noStore)
    if (answered.status === HTTP_STATUSES.noContent) return reply.send()
    return reply.header(HEADERS.contentType, CONTENT_TYPES.json).send(JSON.stringify(answered.body))
  })
}
