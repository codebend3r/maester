import { describe, expect, it, mock } from 'bun:test'
import { proxyPicture } from '@/netlify/functions/pictures/pictures'

const ORIGIN = 'https://raven.example.synology.me:8443'
const PICTURE = 'https://raven.maester.tv/api/pictures/items/4/backdrop/abc'

type UpstreamProps = { status?: number; type?: string }

const upstream = ({ status = 200, type = 'image/jpeg' }: UpstreamProps = {}) =>
  mock(
    async (_url: URL, _init: { method: string }) =>
      new Response('bytes', { status, headers: { 'content-type': type } }),
  )

describe('proxyPicture', () => {
  it("fetches the picture's path from raven and keeps it in the durable cache across deploys", async () => {
    const fetchUpstream = upstream()
    const response = await proxyPicture({
      request: new Request(`${PICTURE}?utm=1`),
      origin: ORIGIN,
      fetchUpstream,
    })
    expect(fetchUpstream).toHaveBeenCalledWith(
      new URL(`${ORIGIN}/api/pictures/items/4/backdrop/abc`),
      {
        method: 'GET',
      },
    )
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('bytes')
    expect(response.headers.get('content-type')).toBe('image/jpeg')
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    expect(response.headers.get('netlify-cdn-cache-control')).toBe(
      'public, durable, max-age=31536000, immutable',
    )
    expect(response.headers.get('netlify-cache-id')).toBe('raven-pictures')
  })

  it('hands on the width an address names, and nothing else of its query', async () => {
    const fetchUpstream = upstream()
    await proxyPicture({
      request: new Request(`${PICTURE}?w=1920&utm=1`),
      origin: ORIGIN,
      fetchUpstream,
    })
    await proxyPicture({
      request: new Request(`${PICTURE}?w=wide`),
      origin: ORIGIN,
      fetchUpstream,
    })
    expect(fetchUpstream.mock.calls.map(([url]) => String(url))).toEqual([
      `${ORIGIN}/api/pictures/items/4/backdrop/abc?w=1920`,
      `${ORIGIN}/api/pictures/items/4/backdrop/abc`,
    ])
  })

  it('shows the picture at its own width, kept by no cache, where the server refuses the width', async () => {
    const fetchUpstream = mock(
      async (url: URL) =>
        new Response('bytes', {
          status: url.search === '' ? 200 : 400,
          headers: { 'content-type': 'image/png' },
        }),
    )
    const response = await proxyPicture({
      request: new Request(`${PICTURE}?w=1920`),
      origin: ORIGIN,
      fetchUpstream,
    })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('netlify-cdn-cache-control')).toBe('no-store')
  })

  it('passes a refusal on with its status, kept by no cache', async () => {
    const response = await proxyPicture({
      request: new Request(PICTURE),
      origin: ORIGIN,
      fetchUpstream: upstream({ status: 404 }),
    })
    expect(response.status).toBe(404)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('netlify-cdn-cache-control')).toBe('no-store')
    expect(response.headers.get('netlify-cache-id')).toBeNull()
  })

  it('asks raven with the method it was asked with', async () => {
    const fetchUpstream = upstream()
    await proxyPicture({
      request: new Request(PICTURE, { method: 'HEAD' }),
      origin: ORIGIN,
      fetchUpstream,
    })
    expect(fetchUpstream).toHaveBeenCalledWith(expect.any(URL), { method: 'HEAD' })
  })
})
