import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Controller, Get, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CACHE_POLICIES, CONTENT_TYPES, HEADERS, HTTP_METHODS, SAFE_HEADERS } from '@shared/http'
import { pagePolicyOf } from '@/pagePolicy'
import { sendSafeHeaders } from '@/safeHeaders'
import { serveWebApp } from '@/serveWebApp'

const THEME = 'document.title = "app"'

const PAGE = `<!doctype html><title>app</title><script>${THEME}</script>`

@Controller('api')
class PingController {
  @Get('ping')
  ping(): { ok: boolean } {
    return { ok: true }
  }
}

@Module({ controllers: [PingController] })
class TestModule {}

type BootProps = { webDir: string | null }

const boot = async ({ webDir }: BootProps): Promise<NestFastifyApplication> => {
  const app = await NestFactory.create<NestFastifyApplication>(TestModule, new FastifyAdapter(), {
    logger: false,
  })
  sendSafeHeaders({ app })
  await serveWebApp({ app, webDir, serverPrefixes: ['/api/', '/internal/'] })
  await app.init()
  await app.getHttpAdapter().getInstance().ready()
  return app
}

describe('serveWebApp', () => {
  const state: { dir: string; app: NestFastifyApplication | null } = { dir: '', app: null }
  const app = (): NestFastifyApplication => {
    if (!state.app) throw new Error('The app is not booted')
    return state.app
  }

  beforeAll(async () => {
    state.dir = await mkdtemp(join(tmpdir(), 'shared-web-'))
    await mkdir(join(state.dir, 'assets'), { recursive: true })
    await writeFile(join(state.dir, 'index.html'), PAGE)
    await writeFile(join(state.dir, 'section.html'), PAGE)
    await writeFile(join(state.dir, 'assets', 'app-1a2b.js'), 'console.log("app")')
    state.app = await boot({ webDir: state.dir })
  })

  afterAll(async () => {
    await state.app?.close()
    await rm(state.dir, { recursive: true, force: true })
  })

  it("answers a client route with the app's page, never cached", async () => {
    const page = await app().inject({ method: HTTP_METHODS.get, url: '/library/3?view=grid' })
    expect(page.statusCode).toBe(200)
    expect(page.body).toContain('<title>app</title>')
    expect(page.headers[HEADERS.cacheControl]).toBe(CACHE_POLICIES.noCache)
  })

  it('names what a page carries inline in its policy, however the page was asked for', async () => {
    const policy = pagePolicyOf(PAGE)
    expect(policy).toContain(createHash('sha256').update(THEME).digest('base64'))
    const pages = await Promise.all(
      ['/', '/library/3', '/section', '/section.html'].map((url) =>
        app().inject({ method: HTTP_METHODS.get, url }),
      ),
    )
    pages.forEach((page) => {
      expect(page.statusCode).toBe(200)
      expect(page.headers[HEADERS.contentSecurityPolicy]).toBe(policy)
    })
  })

  it('tells a browser to trust the types it names and frame nothing, on every answer', async () => {
    const answers = await Promise.all(
      ['/', '/assets/app-1a2b.js', '/api/ping', '/api/nope'].map((url) =>
        app().inject({ method: HTTP_METHODS.get, url }),
      ),
    )
    answers.forEach((answer) => expect(answer.headers).toMatchObject(SAFE_HEADERS))
  })

  it('serves fingerprinted assets to be cached for good', async () => {
    const asset = await app().inject({ method: HTTP_METHODS.get, url: '/assets/app-1a2b.js' })
    expect(asset.body).toBe('console.log("app")')
    expect(asset.headers[HEADERS.cacheControl]).toBe(CACHE_POLICIES.immutable)
  })

  it("keeps the server's own routes working", async () => {
    const ping = await app().inject({ method: HTTP_METHODS.get, url: '/api/ping' })
    expect(ping.json()).toEqual({ ok: true })
  })

  it('answers a miss under any server prefix with a JSON 404', async () => {
    const misses = await Promise.all(
      ['/api/nope', '/internal/nope'].map((url) => app().inject({ method: HTTP_METHODS.get, url })),
    )
    misses.forEach((miss) => {
      expect(miss.statusCode).toBe(404)
      expect(miss.headers[HEADERS.contentType]).toContain(CONTENT_TYPES.json)
    })
  })

  it('answers anything but a GET with a JSON 404, client route or not', async () => {
    const miss = await app().inject({ method: HTTP_METHODS.post, url: '/library/3', payload: {} })
    expect(miss.statusCode).toBe(404)
    expect(miss.headers[HEADERS.contentType]).toContain(CONTENT_TYPES.json)
  })

  it('answers a client route with a JSON 404 when there is no web app to serve', async () => {
    const bare = await boot({ webDir: null })
    try {
      const miss = await bare.inject({ method: HTTP_METHODS.get, url: '/library/3' })
      expect(miss.statusCode).toBe(404)
      expect(miss.headers[HEADERS.contentType]).toContain(CONTENT_TYPES.json)
    } finally {
      await bare.close()
    }
  })
})
