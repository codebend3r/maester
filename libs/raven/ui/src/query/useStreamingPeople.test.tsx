import { describe, expect, it } from 'bun:test'
import { PLAYBACK_MODES, STREAM_PURPOSES } from '@raven/core'
import { QueryClient } from '@tanstack/react-query'
import { waitFor } from '@testing-library/react'
import { ravenQueriesFor } from '@/query/ravenQueries'
import { useStreamingPeople } from '@/query/useStreamingPeople'
import { mediaItem } from '@/test/fixtures'
import { recordingApi } from '@/test/recordingApi'
import { renderQueryHook } from '@/test/renderQueryHook'

type StreamOfProps = { id: string; viewer: string }

const streamOf = ({ id, viewer }: StreamOfProps) => ({
  id,
  purpose: STREAM_PURPOSES.play,
  media: mediaItem(),
  libraryName: 'Films',
  mode: PLAYBACK_MODES.direct,
  browser: 'Safari',
  device: 'iPhone',
  address: '203.0.113.9',
  startedAt: '2026-12-24T18:00:00.000Z',
  lastSeenAt: '2026-12-24T18:10:00.000Z',
  position: 30,
  viewer,
  audio: null,
  sendRate: null,
  quality: null,
})

const STREAMS = [
  streamOf({ id: 'one', viewer: 'mara@example.com' }),
  streamOf({ id: 'two', viewer: 'mara@example.com' }),
  streamOf({ id: 'three', viewer: 'theo@example.com' }),
]

const freshClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe('useStreamingPeople', () => {
  it('counts the people in the answer the Streams page reads too', async () => {
    const { api, calls } = recordingApi({ body: STREAMS })
    const queries = ravenQueriesFor(api)
    const client = freshClient()
    const { result } = renderQueryHook({
      client,
      hook: () => useStreamingPeople({ queries, canAsk: true }),
    })

    expect(result.current).toBe(0)
    await waitFor(() => expect(result.current).toBe(2))
    expect(calls.map(({ url }) => url)).toEqual(['/api/streams'])
    expect(client.getQueryData(queries.liveStreamsQuery.queryKey)).toHaveLength(3)
  })

  it('asks nothing for whoever may not, and reads none though the cache holds some', () => {
    const { api, calls } = recordingApi({ body: STREAMS })
    const queries = ravenQueriesFor(api)
    const client = freshClient()
    client.setQueryData([...queries.liveStreamsQuery.queryKey], STREAMS)
    const { result } = renderQueryHook({
      client,
      hook: () => useStreamingPeople({ queries, canAsk: false }),
    })

    expect(result.current).toBe(0)
    expect(calls).toEqual([])
  })

  it('asks nothing while what shows it is covered, and keeps the last number', () => {
    const { api, calls } = recordingApi({ body: STREAMS })
    const queries = ravenQueriesFor(api)
    const client = freshClient()
    client.setQueryData([...queries.liveStreamsQuery.queryKey], STREAMS, { updatedAt: 0 })
    const { result } = renderQueryHook({
      client,
      hook: () => useStreamingPeople({ queries, canAsk: true, isInFront: false }),
    })

    expect(result.current).toBe(2)
    expect(calls).toEqual([])
  })

  it('asks less often than the Streams page, and never for a hidden page', () => {
    const { liveStreamsQuery, streamingPeopleQuery } = ravenQueriesFor(
      recordingApi({ body: STREAMS }).api,
    )
    expect(streamingPeopleQuery.queryKey).toEqual(liveStreamsQuery.queryKey)
    expect(liveStreamsQuery.refetchInterval).toBe(2_000)
    expect(streamingPeopleQuery.refetchInterval).toBe(10_000)
    expect(streamingPeopleQuery.refetchIntervalInBackground).toBeUndefined()
  })
})
