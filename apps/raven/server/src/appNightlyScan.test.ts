import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { AUTH_SCHEMES, HEADERS, HTTP_METHODS } from '@shared/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp } from '@/app'
import { NightlyScan } from '@/scanner/nightlyScan'
import { NIGHTLY_SCAN_PATH } from '@/scanner/nightlyScanController'
import { ScanControl } from '@/scanner/scanControl'
import { ScannerService } from '@/scanner/scannerService'
import { adminCookie, NOT_WATCHING, testConfig } from '@/test/app'
import { encodeClip } from '@/test/clips'
import { apiFor } from '@/test/server'

const KEY = 'k'.repeat(40)

describe('the nightly scan route', () => {
  const state: {
    root: string
    admin: string
    ids: readonly number[]
    app: NestFastifyApplication | null
  } = { root: '', admin: '', ids: [], app: null }
  const app = (): NestFastifyApplication => {
    if (!state.app) throw new Error('app not started')
    return state.app
  }
  const ask = (key: string | null) =>
    app().inject({
      method: HTTP_METHODS.post,
      url: NIGHTLY_SCAN_PATH,
      headers: key === null ? {} : { [HEADERS.authorization]: `${AUTH_SCHEMES.bearer} ${key}` },
    })
  const libraries = () => apiFor({ app: app(), cookie: state.admin }).listLibraries()

  beforeAll(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-nightly-'))
    const films = join(state.root, 'films')
    const moved = join(state.root, 'moved')
    await encodeClip({ path: join(films, 'Heat (1995).mp4'), seconds: 2 })
    await encodeClip({ path: join(moved, 'Thief (1981).mp4'), seconds: 2 })
    state.app = await createApp({
      config: {
        ...testConfig({ dataDir: join(state.root, 'data'), mediaDir: state.root }),
        scanApiKey: KEY,
      },
      quiet: true,
      watch: NOT_WATCHING,
    })
    await state.app.init()
    state.admin = await adminCookie(state.app)
    const api = apiFor({ app: state.app, cookie: state.admin })
    const first = await api.createLibrary({ name: 'Films', paths: [films] })
    const second = await api.createLibrary({ name: 'Moved', paths: [moved] })
    state.ids = [first.id, second.id]
    await app().get(ScannerService).whenIdle(first.id)
    await app().get(ScannerService).whenIdle(second.id)
    await rm(moved, { recursive: true })
  })

  afterAll(async () => {
    await state.app?.close()
    await rm(state.root, { recursive: true, force: true, maxRetries: 5 })
  })

  it('refuses a missing or wrong key and scans nothing', async () => {
    const before = await libraries()
    const answers = await Promise.all([ask(null), ask('wrong'), ask(`${KEY}x`)])
    expect(answers.map(({ statusCode }) => statusCode)).toEqual([401, 401, 401])
    expect((await libraries()).map(({ scan }) => scan)).toEqual(before.map(({ scan }) => scan))
  })

  it('answers unavailable while scans are stopped', async () => {
    app().get(ScanControl).setStopped(true)
    expect((await ask(KEY)).statusCode).toBe(503)
    app().get(ScanControl).setStopped(false)
  })

  it('fully scans every library, and one whose folder has gone says so and keeps its videos', async () => {
    const before = await libraries()
    await mkdir(join(state.root, 'films', 'later'))
    await encodeClip({ path: join(state.root, 'films', 'later', 'Ronin (1998).mp4'), seconds: 2 })
    const answer = await ask(KEY)
    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toEqual({ libraries: 2 })
    await app().get(NightlyScan).whenDone()
    const after = await libraries()
    expect(after.map(({ scan }) => scan.finishedAt)).not.toEqual(
      before.map(({ scan }) => scan.finishedAt),
    )
    const byName = new Map(after.map((library) => [library.name, library]))
    expect(byName.get('Films')).toMatchObject({ itemCount: 2, scan: { error: null } })
    expect(byName.get('Moved')).toMatchObject({
      itemCount: 1,
      scan: { error: expect.stringContaining('Could not read') },
    })
  })

  it('scans one library after another, and leaves the rest once the server drains', async () => {
    const scan = vi.spyOn(app().get(ScannerService), 'scan')
    const nightly = app().get(NightlyScan)
    expect((await ask(KEY)).statusCode).toBe(200)
    expect(scan).toHaveBeenCalledTimes(1)
    expect((await ask(KEY)).statusCode).toBe(200)
    nightly.onModuleDestroy()
    await nightly.whenDone()
    expect(scan.mock.calls).toEqual([[state.ids[0]]])
    expect((await ask(KEY)).statusCode).toBe(503)
  })
})
