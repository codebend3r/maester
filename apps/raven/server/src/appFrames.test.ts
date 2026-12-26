import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import type { ApiClient } from '@raven/core'
import { CONTENT_TYPES, HEADERS, HTTP_METHODS, HTTP_STATUSES } from '@shared/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '@/app'
import { FramesService } from '@/frames/framesService'
import { RAVEN_CACHE_POLICIES } from '@/http'
import { ScannerService } from '@/scanner/scannerService'
import { NOT_WATCHING, adminCookie, injectAs, testConfig } from '@/test/app'
import { encodeClip, jpegSize } from '@/test/clips'
import { apiFor } from '@/test/server'

type Fixture = {
  app: NestFastifyApplication
  api: ApiClient
  dir: string
  cookie: string
  libraryId: number
}

describe('the frames of a film strip, over the API', () => {
  const opened: Fixture[] = []
  const fixture = (): Fixture => {
    const [open] = opened
    if (!open) throw new Error('The app has not started')
    return open
  }

  beforeAll(async () => {
    const dir = await mkdtemp(join(tmpdir(), 'raven-app-frames-'))
    const mediaDir = join(dir, 'media')
    await mkdir(join(dir, 'data'), { recursive: true })
    await encodeClip({ path: join(mediaDir, 'Heat.mkv'), seconds: 12, keyframeEvery: 1 })
    const app = await createApp({
      config: testConfig({ dataDir: join(dir, 'data'), mediaDir }),
      quiet: true,
      watch: NOT_WATCHING,
    })
    await app.init()
    const cookie = await adminCookie(app)
    const api = apiFor({ app, cookie })
    const { id: libraryId } = await api.createLibrary({ name: 'Films', paths: [mediaDir] })
    await app.get(ScannerService).whenIdle(libraryId)
    opened.push({ app, api, dir, cookie, libraryId })
  })

  afterAll(async () => {
    await Promise.all(
      opened.map(async ({ app, dir }) => {
        await app.close()
        await rm(dir, { recursive: true, force: true })
      }),
    )
  })

  it('are made once asked for, each a small JPEG the device may keep', async () => {
    const { app, api, cookie, libraryId } = fixture()
    const [film] = await api.listMedia({ libraryId })
    const id = film?.id ?? 0
    expect(await api.getVideoFrames(id)).toMatchObject({ interval: 5, count: 3, step: null })
    await app.get(FramesService).whenIdle()
    const frames = await api.getVideoFrames(id)
    expect(frames).toMatchObject({ step: 1, isDone: true })

    const inject = injectAs({ app, cookie })
    const url = api.videoFrameUrl({ id, version: frames.version, index: 2 })
    const frame = await inject({ method: HTTP_METHODS.get, url })
    expect(frame.headers[HEADERS.contentType]).toBe(CONTENT_TYPES.jpeg)
    expect(frame.headers[HEADERS.cacheControl]).toBe(RAVEN_CACHE_POLICIES.privateImmutable)
    expect(jpegSize(frame.rawPayload)).toEqual({ width: 480, height: 360 })

    const missing = api.videoFrameUrl({ id, version: frames.version, index: 3 })
    expect((await inject({ method: HTTP_METHODS.get, url: missing })).statusCode).toBe(
      HTTP_STATUSES.notFound,
    )
  })
})
