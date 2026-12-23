import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  DOWNLOAD_PERMIT_HEADER,
  LOCKED_STATUS,
  MOST_DOWNLOAD_PERMITS,
  PLAYBACK_MODES,
  HLS_PARAMS,
  MEDIA_TICKET_PARAM,
  toQueryString,
} from '@raven/core'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { DOWNLOAD_PERMIT_MS } from '@/lock/downloadPermits'
import { authFixture } from '@/test/auth'
import {
  CALLER_KINDS,
  type CallerKind,
  ROUTES,
  type Route,
  TOKEN_CARRIERS,
  addLeftovers,
  createEnforcedApp,
  downloadPermitsFor,
  headersFor,
  mintedTicket,
  pathOf,
  permitHeaderFor,
  pinMoves,
  withTicket,
} from '@/test/enforced'

// The headers one request sends.
type SentHeaders = Record<string, string>

describe('download permits past the PIN lock', () => {
  const PIN = '6116'

  let fixture: Awaited<ReturnType<typeof authFixture>>
  let locked: Awaited<ReturnType<typeof createEnforcedApp>>
  let root: string
  let other: number
  let pin: ReturnType<typeof pinMoves>

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'raven-enforcement-permits-'))
    fixture = await authFixture()
    locked = await createEnforcedApp({ root, fixture, libraryPin: PIN })
    other = (await addLeftovers({ enforced: locked })).duplicate
    pin = pinMoves({ enforced: locked, fixture, pin: PIN })
    await pin.setLocked({ isLocked: true })
  })

  afterAll(async () => {
    await locked.app.close()
    await rm(root, { recursive: true, force: true, maxRetries: 5 })
  })

  const as = (caller: CallerKind) => headersFor({ fixture, caller, via: TOKEN_CARRIERS.bearer })

  type GetProps = { route: Route; headers: SentHeaders; id?: number }

  const statusOf = async ({ route, headers, id = locked.ids.video }: GetProps): Promise<number> =>
    (await locked.app.inject({ url: pathOf({ route, params: { id } }), headers })).statusCode

  // The owner's Bearer with a permit asked for past the PIN, and no unlock beside it.
  const permittedOwner = async () => {
    const owner = await as(CALLER_KINDS.owner)
    const { headers } = await pin.unlock({ headers: owner })
    const permit = await permitHeaderFor({ app: locked.app, mediaId: locked.ids.video, headers })
    return { ...owner, ...permit }
  }

  // What a download asks before its bytes.
  const DOWNLOAD_ROUTES = [ROUTES.mediaTicket, ROUTES.tracks, ROUTES.deviceDownload]

  it('gives one for each media the caller can see now, and leaves the rest out', async () => {
    const mediaIds = [locked.ids.video, locked.ids.video, 999_999]
    const owner = await as(CALLER_KINDS.owner)
    const { headers } = await pin.unlock({ headers: owner })
    const ask = (sent: SentHeaders) =>
      downloadPermitsFor({ app: locked.app, mediaIds, headers: sent })
    expect(await ask(headers)).toEqual([
      expect.objectContaining({ mediaId: locked.ids.video, isLocked: true }),
    ])
    expect(await ask(owner)).toEqual([])
    expect(await ask(await as(CALLER_KINDS.member))).toEqual([])
  })

  it('refuses a body that is not a list of ids, or one too long', async () => {
    const headers = await as(CALLER_KINDS.owner)
    const answers = await Promise.all(
      [{}, { mediaIds: ['1'] }, { mediaIds: Array(MOST_DOWNLOAD_PERMITS + 1).fill(1) }].map(
        (payload) =>
          locked.app.inject({
            method: ROUTES.downloadPermits.method,
            url: ROUTES.downloadPermits.path,
            headers,
            payload,
          }),
      ),
    )
    expect(answers.map(({ statusCode }) => statusCode)).toEqual([400, 400, 400])
  })

  it('opens what a download asks for once the PIN has locked again, and nothing else', async () => {
    const owner = await as(CALLER_KINDS.owner)
    const permitted = await permittedOwner()
    const statuses = (headers: SentHeaders) =>
      Promise.all(DOWNLOAD_ROUTES.map((route) => statusOf({ route, headers })))
    expect(await statuses(owner)).toEqual(DOWNLOAD_ROUTES.map(() => LOCKED_STATUS))
    expect(await statuses(permitted)).toEqual(DOWNLOAD_ROUTES.map(() => 200))
    const shut = [ROUTES.media, ROUTES.file, ROUTES.thumbnail]
    expect(await Promise.all(shut.map((route) => statusOf({ route, headers: permitted })))).toEqual(
      shut.map(() => LOCKED_STATUS),
    )
    expect(await statusOf({ route: ROUTES.mediaTicket, headers: permitted, id: other })).toBe(
      LOCKED_STATUS,
    )
  })

  it('mints a ticket that opens the file, and plays nothing', async () => {
    const params = { id: locked.ids.video }
    const mintWith = (headers: SentHeaders) =>
      mintedTicket({ app: locked.app, route: ROUTES.mediaTicket, id: params.id, headers })
    const ticket = await mintWith(await permittedOwner())
    const file = await locked.app.inject({
      url: withTicket({ route: ROUTES.file, params, ticket }),
    })
    expect(file.statusCode).toBe(200)
    const master = await locked.app.inject({
      url: `${pathOf({ route: ROUTES.hlsMaster, params })}?${toQueryString({
        [HLS_PARAMS.mode]: PLAYBACK_MODES.remux,
        [MEDIA_TICKET_PARAM]: ticket,
      })}`,
    })
    expect(master.statusCode).toBe(LOCKED_STATUS)
  })

  it('is worth nothing to another account, signed for another expiry, or once it runs out', async () => {
    const permitted = await permittedOwner()
    const token = permitted[DOWNLOAD_PERMIT_HEADER] ?? ''
    const route = ROUTES.mediaTicket
    const members = { ...(await as(CALLER_KINDS.member)), [DOWNLOAD_PERMIT_HEADER]: token }
    expect(await statusOf({ route, headers: members })).toBe(404)
    const [expiresAt = '', signature = ''] = token.split('.')
    const forged = {
      ...permitted,
      [DOWNLOAD_PERMIT_HEADER]: `${Number(expiresAt) + 1}.${signature}`,
    }
    expect(await statusOf({ route, headers: forged })).toBe(LOCKED_STATUS)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + DOWNLOAD_PERMIT_MS + 1_000 })
    try {
      const later = { ...(await as(CALLER_KINDS.owner)), [DOWNLOAD_PERMIT_HEADER]: token }
      expect(await statusOf({ route, headers: later })).toBe(LOCKED_STATUS)
    } finally {
      vi.useRealTimers()
    }
  })

  it('lets no member past a lock put on a library since they asked', async () => {
    await pin.setLocked({ isLocked: false })
    const member = await as(CALLER_KINDS.member)
    const permit = await permitHeaderFor({
      app: locked.app,
      mediaId: locked.ids.video,
      headers: member,
    })
    await pin.setLocked({ isLocked: true })
    expect(await statusOf({ route: ROUTES.mediaTicket, headers: { ...member, ...permit } })).toBe(
      404,
    )
  })
})
