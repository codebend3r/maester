import { describe, expect, test } from 'bun:test'
import { ARR_KINDS } from '@/constants'
import { readInstances } from '@/instances'

describe('readInstances', () => {
  test('pairs each URL with its key and optional requests root', () => {
    const instances = readInstances({
      env: {
        SONARR_VERMITHOR_URL: 'http://nas:8989/',
        SONARR_VERMITHOR_API_KEY: 'a',
        SONARR_VERMITHOR_REQUESTS: '/Vermithor/TV/Requests',
        LIDARR_VERMITHOR_URL: 'http://nas:8686',
        LIDARR_VERMITHOR_API_KEY: 'b',
      },
    })
    expect(instances).toEqual([
      {
        kind: ARR_KINDS.sonarr,
        name: 'VERMITHOR',
        url: 'http://nas:8989',
        apiKey: 'a',
        requestsRoot: '/Vermithor/TV/Requests',
      },
      {
        kind: ARR_KINDS.lidarr,
        name: 'VERMITHOR',
        url: 'http://nas:8686',
        apiKey: 'b',
        requestsRoot: undefined,
      },
    ])
  })

  test('an instance with no key is left out', () => {
    expect(readInstances({ env: { RADARR_MELEYS_URL: 'http://nas:7878' } })).toEqual([])
  })
})
