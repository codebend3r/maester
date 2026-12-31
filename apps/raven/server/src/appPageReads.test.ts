import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HTTP_STATUSES } from '@shared/server'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { authFixture } from '@/test/auth'
import {
  CALLER_KINDS,
  ROUTES,
  type Route,
  TOKEN_CARRIERS,
  createEnforcedApp,
  headersFor,
  pathOf,
} from '@/test/enforced'

// Far longer than any read should take, as one can on a NAS whose disks are busy.
const SLOW_READ_MS = 30_000

const READS_IN_A_ROW = 5

describe('pages on a slow server', () => {
  let fixture: Awaited<ReturnType<typeof authFixture>>
  let enforced: Awaited<ReturnType<typeof createEnforcedApp>>
  let root: string

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'raven-page-reads-'))
    fixture = await authFixture()
    enforced = await createEnforcedApp({ root, fixture })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    await enforced.app.close()
    await rm(root, { recursive: true, force: true, maxRetries: 5 })
  })

  const statusOf = async (route: Route): Promise<number> => {
    const answer = await enforced.app.inject({
      method: route.method,
      url: pathOf({ route, params: { id: enforced.ids.library } }),
      headers: await headersFor({
        fixture,
        caller: CALLER_KINDS.member,
        via: TOKEN_CARRIERS.bearer,
      }),
    })
    return answer.statusCode
  }

  it.each([ROUTES.home, ROUTES.libraryMediaPage, ROUTES.libraryMedia])(
    'never refuses $path, however long the reads before it took',
    async (route) => {
      const clock = { ms: performance.now() }
      vi.spyOn(performance, 'now').mockImplementation(() => {
        clock.ms += SLOW_READ_MS
        return clock.ms
      })
      const statuses = await Array.from({ length: READS_IN_A_ROW }).reduce<Promise<number[]>>(
        async (before) => [...(await before), await statusOf(route)],
        Promise.resolve([]),
      )
      expect(statuses).toEqual(Array.from({ length: READS_IN_A_ROW }, () => HTTP_STATUSES.ok))
    },
  )
})
