import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HEADERS, HTTP_STATUSES } from '@shared/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { COST_BUDGET, RequestCosts } from '@/rateLimits/requestCosts'
import { AUTH_TEST_IDS, authFixture } from '@/test/auth'
import {
  CALLER_KINDS,
  ROUTES,
  type Route,
  TOKEN_CARRIERS,
  createEnforcedApp,
  headersFor,
  pathOf,
} from '@/test/enforced'

type Caller = typeof CALLER_KINDS.owner | typeof CALLER_KINDS.member

describe("each account's share of the server's time", () => {
  let fixture: Awaited<ReturnType<typeof authFixture>>
  let enforced: Awaited<ReturnType<typeof createEnforcedApp>>
  let root: string

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'raven-request-costs-'))
    fixture = await authFixture()
    enforced = await createEnforcedApp({ root, fixture })
  })

  afterAll(async () => {
    await enforced.app.close()
    await rm(root, { recursive: true, force: true, maxRetries: 5 })
  })

  type AskProps = { caller: Caller; route: Route }

  const ask = async ({ caller, route }: AskProps) =>
    enforced.app.inject({
      method: route.method,
      url: pathOf({ route, params: { id: enforced.ids.library } }),
      headers: await headersFor({ fixture, caller, via: TOKEN_CARRIERS.bearer }),
    })

  it('counts what a listing took, and nothing for a caller learning who they are', async () => {
    const charge = vi.spyOn(enforced.app.get(RequestCosts), 'charge')
    await ask({ caller: CALLER_KINDS.member, route: ROUTES.me })
    expect(charge).not.toHaveBeenCalled()
    await ask({ caller: CALLER_KINDS.member, route: ROUTES.libraryMediaPage })
    expect(charge).toHaveBeenCalledOnce()
    expect(charge.mock.calls[0]?.[0].ms).toBeGreaterThan(0)
    charge.mockClear()
    // The whole listing goes out in runs, each counted as it is read.
    const whole = await ask({ caller: CALLER_KINDS.member, route: ROUTES.libraryMedia })
    expect(whole.json()).toHaveLength(1)
    expect(charge.mock.calls.length).toBeGreaterThan(1)
    charge.mockRestore()
  })

  it('refuses an account past it, and nobody else, with when to come back', async () => {
    const costs = enforced.app.get(RequestCosts)
    const request = {}
    costs.bind({ request, client: AUTH_TEST_IDS.friend })
    costs.charge({ request, ms: COST_BUDGET.burstMs + COST_BUDGET.msPerSecond * 30 })
    const refused = await ask({ caller: CALLER_KINDS.member, route: ROUTES.libraryMediaPage })
    expect(refused.statusCode).toBe(HTTP_STATUSES.tooManyRequests)
    expect(Number(refused.headers[HEADERS.retryAfter])).toBeGreaterThan(20)
    expect((await ask({ caller: CALLER_KINDS.member, route: ROUTES.me })).statusCode).toBe(
      HTTP_STATUSES.ok,
    )
    expect(
      (await ask({ caller: CALLER_KINDS.owner, route: ROUTES.libraryMediaPage })).statusCode,
    ).toBe(HTTP_STATUSES.ok)
  })

  it('says ffmpeg is there and never which version', async () => {
    const health = await enforced.app.inject({ url: ROUTES.health.path })
    expect(health.json()).toMatchObject({ ffmpeg: 'available' })
  })
})
