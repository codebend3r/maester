import {
  ACCOUNT_REST_PATH,
  ACCOUNT_RPC_PATH,
  ACCOUNT_TABLES,
  AUTH_CONFIG_STATES,
  AUTH_PATHS,
  AUTH_REFUSALS,
  DEVICE_CLAIM_STATUSES,
  DEVICE_SIGN_IN_ARGS,
  DEVICE_SIGN_IN_RPCS,
  ROUTES,
  isAccount,
  isAuthConfig,
  isDeviceClaim,
  isStartedDeviceSignIns,
  isString,
  object,
} from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { HTTP_METHODS, HTTP_STATUSES } from '@shared/server'
import { describe, expect, it } from 'vitest'
import { AUTH_FIELDS, GRANT_PARAM, GRANTS } from '@raven/core/fixtureAuth'
import {
  CLAIM_FIELDS,
  type FixtureAsk,
  SUPABASE_PATHS,
  createFixtureAccounts,
} from '@/e2e/fixtureAccounts'

const { user, paths, params, ownerOffer } = FIXTURE_SERVER.accounts

const ORIGIN = 'http://127.0.0.1:8490'
const SERVER_ID = '40000000-0000-4000-8000-000000000001'
const TV = 'Raven on Apple TV'
const CODE = 'BCDFGHJK'
const TEN_MINUTES_MS = 600_000

type AskProps = Partial<Omit<FixtureAsk, 'query' | 'body'>> & {
  query?: Record<string, string>
  body?: Record<string, unknown>
}

const askOf = ({ query = {}, body, ...ask }: AskProps): FixtureAsk => ({
  method: HTTP_METHODS.post,
  pathname: '/',
  bearer: null,
  origin: ORIGIN,
  serverId: SERVER_ID,
  ...ask,
  query: new URLSearchParams(query),
  body: body === undefined ? null : JSON.stringify(body),
})

type SignInProps = { password: string }

type Answered = { body: unknown }

// A session as Supabase Auth answers one, and a code a suite seeded, as far as the test reads them.
const isTokens = object({ access_token: isString, refresh_token: isString })
const isSeeded = object({ deviceCode: isString, userCode: isString })

// The tokens of a session a sign in answered.
const tokensOf = ({ body }: Answered) => {
  if (!isTokens(body)) throw new Error('The sign in answered no session')
  return { access: body.access_token, refresh: body.refresh_token }
}

// The secret a TV asks with, of a code a suite seeded.
const seededDeviceCode = ({ body }: Answered): string => {
  if (!isSeeded(body)) throw new Error('The suite route seeded no code')
  return body.deviceCode
}

type RpcProps = { name: string; code: string; bearer: string | null }

// A stand-in on a clock the test moves, and what a test asks of it.
const standIn = () => {
  const clock = { now: 1_000 }
  const accounts = createFixtureAccounts({ now: () => clock.now })
  const ask = (props: AskProps) => accounts.answer(askOf(props))
  const signIn = ({ password }: SignInProps = { password: user.password }) =>
    ask({
      pathname: SUPABASE_PATHS.token,
      query: { [GRANT_PARAM]: GRANTS.password },
      body: { [AUTH_FIELDS.email]: user.email, [AUTH_FIELDS.password]: password },
    })
  const rpc = ({ name, code, bearer }: RpcProps) =>
    ask({
      pathname: `${ACCOUNT_RPC_PATH}${name}`,
      bearer,
      body: { [DEVICE_SIGN_IN_ARGS.code]: code },
    })
  const claim = (deviceCode: string) =>
    ask({ pathname: SUPABASE_PATHS.claim, body: { [CLAIM_FIELDS.deviceCode]: deviceCode } }).body
  return { accounts, clock, ask, signIn, rpc, claim }
}

describe('the fixture’s stand-in Supabase project', () => {
  it('leaves the accountless server’s routes alone until a suite asks for the account', () => {
    const { accounts, ask } = standIn()
    const config = { method: HTTP_METHODS.get, pathname: AUTH_PATHS.config, bearer: null }
    const me = { method: HTTP_METHODS.get, pathname: AUTH_PATHS.me, bearer: null }

    expect(accounts.isOwn(config)).toBe(false)
    expect(accounts.isOwn(me)).toBe(false)
    expect(accounts.isOwn({ ...me, pathname: ROUTES.getHome.path })).toBe(false)

    ask({ pathname: paths.offer })
    expect(accounts.isOwn(config)).toBe(true)
    expect(accounts.isOwn(me)).toBe(false)
    const answered = ask(config).body
    expect(isAuthConfig(answered) && answered.state === AUTH_CONFIG_STATES.ready).toBe(true)
    expect(answered).toMatchObject({ supabaseUrl: ORIGIN, webUrl: ORIGIN, serverId: SERVER_ID })

    ask({ pathname: paths.reset })
    expect(accounts.isOwn(config)).toBe(false)
  })

  it('signs the account in, renews it once per refresh token, and signs it out', () => {
    const { accounts, ask, signIn } = standIn()
    expect(signIn({ password: 'wrong' }).status).toBe(HTTP_STATUSES.badRequest)

    const first = tokensOf(signIn())
    const me = { method: HTTP_METHODS.get, pathname: AUTH_PATHS.me, bearer: first.access }
    expect(accounts.isOwn(me)).toBe(true)
    expect(isAccount(ask(me).body)).toBe(true)
    expect(ask({ ...me, bearer: 'unknown' }).body).toMatchObject({
      reason: AUTH_REFUSALS.signedOut,
    })

    const renew = {
      pathname: SUPABASE_PATHS.token,
      query: { [GRANT_PARAM]: GRANTS.refresh },
      body: { [AUTH_FIELDS.refreshToken]: first.refresh },
    }
    const second = tokensOf(ask(renew))
    expect(isAccount(ask({ ...me, bearer: second.access }).body)).toBe(true)
    expect(ask(renew).status).toBe(HTTP_STATUSES.badRequest)

    expect(ask({ pathname: SUPABASE_PATHS.logout, bearer: second.access }).status).toBe(
      HTTP_STATUSES.noContent,
    )
    expect(ask({ ...me, bearer: second.access }).status).toBe(HTTP_STATUSES.unauthorized)
  })

  it('makes the account the owner’s when a suite offers it so, until it is offered again', () => {
    const { accounts, ask, signIn } = standIn()
    ask({ pathname: paths.offer, query: { [params.owner]: ownerOffer } })
    const { access } = tokensOf(signIn())
    const me = { method: HTTP_METHODS.get, pathname: AUTH_PATHS.me, bearer: access }
    expect(ask(me).body).toMatchObject({ isOwner: true })
    expect(accounts.isManager({ bearer: access })).toBe(true)
    expect(accounts.isManager({ bearer: null })).toBe(false)

    ask({ pathname: paths.offer })
    const member = tokensOf(signIn()).access
    expect(ask({ ...me, bearer: member }).body).toMatchObject({ isOwner: false })
    expect(accounts.isManager({ bearer: member })).toBe(false)
    expect(accounts.isManager({ bearer: access })).toBe(false)
  })

  it('reads the account’s rows as empty', () => {
    const { ask } = standIn()
    const read = ask({
      method: HTTP_METHODS.get,
      pathname: `${ACCOUNT_REST_PATH}${ACCOUNT_TABLES.servers}`,
    })
    expect(read.body).toEqual([])
  })

  it('hands a TV the approver’s session once its code is approved, and only once', () => {
    const { ask, signIn, rpc, claim } = standIn()
    const started = ask({
      pathname: `${ACCOUNT_RPC_PATH}${DEVICE_SIGN_IN_RPCS.start}`,
      body: { [DEVICE_SIGN_IN_ARGS.deviceName]: TV },
    }).body
    if (!isStartedDeviceSignIns(started)) throw new Error('The start answered no sign-in')
    const [{ device_code: deviceCode, user_code: userCode }] = started
    expect(claim(deviceCode)).toEqual({ status: DEVICE_CLAIM_STATUSES.pending })

    // Signed out, the database refuses the approver's two calls.
    expect(rpc({ name: DEVICE_SIGN_IN_RPCS.request, code: userCode, bearer: null }).status).toBe(
      HTTP_STATUSES.unauthorized,
    )

    const { access } = tokensOf(signIn())
    // Typed in lower case with its dash, as a phone may.
    const typed = `${userCode.slice(0, 4)}-${userCode.slice(4)}`.toLowerCase()
    expect(rpc({ name: DEVICE_SIGN_IN_RPCS.request, code: typed, bearer: access }).body).toBe(TV)
    expect(
      rpc({ name: DEVICE_SIGN_IN_RPCS.request, code: 'ZZZZZZZZ', bearer: access }).body,
    ).toBeNull()
    expect(rpc({ name: DEVICE_SIGN_IN_RPCS.approve, code: 'ZZZZZZZZ', bearer: access }).body).toBe(
      false,
    )
    expect(rpc({ name: DEVICE_SIGN_IN_RPCS.approve, code: userCode, bearer: access }).body).toBe(
      true,
    )
    // An approved code waits no longer.
    expect(
      rpc({ name: DEVICE_SIGN_IN_RPCS.request, code: userCode, bearer: access }).body,
    ).toBeNull()
    expect(rpc({ name: DEVICE_SIGN_IN_RPCS.approve, code: userCode, bearer: access }).body).toBe(
      false,
    )

    const claimed = claim(deviceCode)
    if (!isDeviceClaim(claimed) || claimed.status !== DEVICE_CLAIM_STATUSES.approved) {
      throw new Error('The claim handed over no session')
    }
    expect(claimed.session).toMatchObject({ userId: user.id, email: user.email })
    const me = { method: HTTP_METHODS.get, pathname: AUTH_PATHS.me }
    expect(isAccount(ask({ ...me, bearer: claimed.session.accessToken }).body)).toBe(true)
    expect(claim(deviceCode)).toEqual({ status: DEVICE_CLAIM_STATUSES.gone })
  })

  it('seeds a waiting code for a suite and approves it as the account', () => {
    const { clock, ask, claim } = standIn()
    const seeded = ask({
      pathname: paths.pending,
      query: { [params.code]: CODE, [params.device]: TV },
    })
    expect(seeded.body).toMatchObject({ userCode: CODE })
    const deviceCode = seededDeviceCode(seeded)

    const approve = { pathname: paths.approve, query: { [params.code]: 'BCDF-GHJK' } }
    expect(ask(approve).body).toEqual({ isApproved: true })
    expect(ask(approve).body).toEqual({ isApproved: false })
    expect(claim(deviceCode)).toMatchObject({ status: DEVICE_CLAIM_STATUSES.approved })

    // A code nobody approved runs out after ten minutes.
    const late = ask({ pathname: paths.pending, query: { [params.code]: CODE } })
    clock.now += TEN_MINUTES_MS
    expect(ask(approve).body).toEqual({ isApproved: false })
    expect(claim(seededDeviceCode(late))).toEqual({
      status: DEVICE_CLAIM_STATUSES.gone,
    })
  })
})
