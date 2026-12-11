import { describe, expect, test } from 'bun:test'
import { HTTP_METHODS, HTTP_STATUSES } from '@shared/http'
import { createClient, type Fetcher } from '@/client'
import { ARR_KINDS } from '@/constants'

const instance = {
  kind: ARR_KINDS.radarr,
  name: 'TEST',
  url: 'http://arr.test',
  apiKey: 'key',
  requestsRoot: undefined,
}

type Answers = { fetcher: Fetcher; urls: string[] }

const answers = (responses: Response[]): Answers => {
  const urls: string[] = []
  const fetcher: Fetcher = async (input) => {
    urls.push(input)
    const next = responses.shift()
    if (!next) throw new Error('no more answers')
    return next
  }
  return { fetcher, urls }
}

describe('createClient', () => {
  test('retries a locked database and then answers', async () => {
    const { fetcher, urls } = answers([
      new Response('database is locked', { status: HTTP_STATUSES.internalServerError }),
      new Response('[]'),
    ])
    const client = createClient({ instance, fetcher, pause: async () => {} })
    expect(await client.request({ method: HTTP_METHODS.get, path: '/movie' })).toEqual([])
    expect(urls).toEqual(['http://arr.test/api/v3/movie', 'http://arr.test/api/v3/movie'])
  })

  test('any other failure throws', async () => {
    const { fetcher } = answers([new Response('nope', { status: HTTP_STATUSES.notFound })])
    const client = createClient({ instance, fetcher, pause: async () => {} })
    await expect(client.request({ method: HTTP_METHODS.get, path: '/movie' })).rejects.toThrow(
      '404',
    )
  })
})
