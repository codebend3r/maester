import { describe, expect, it } from 'bun:test'
import { ITEM_TYPES, REQUEST_STATUSES, requestKeyOf } from '@raven/core'
import { QueryClient, useQueries } from '@tanstack/react-query'
import { waitFor } from '@testing-library/react'
import { heldTitlesOptions } from '@/query/heldTitles'
import { ravenQueriesFor } from '@/query/ravenQueries'
import { recordingApi } from '@/test/recordingApi'
import { renderQueryHook } from '@/test/renderQueryHook'

const TITLE = { type: ITEM_TYPES.movie, tmdbId: '27205' } as const

type HeldFromProps = { status: string | null }

// The hook's answer for one title whose downloader says `status`, and the calls it made.
const heldFrom = ({ status }: HeldFromProps) => {
  const { api, calls } = recordingApi({ body: { status } })
  const queries = ravenQueriesFor(api)
  const { result } = renderQueryHook({
    client: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    hook: () => useQueries(heldTitlesOptions({ queries, titles: [TITLE] })),
  })
  return { result, calls }
}

describe('heldTitlesOptions', () => {
  it('names the titles a downloader holds, once each holding is read', async () => {
    const { result, calls } = heldFrom({ status: REQUEST_STATUSES.searching })
    expect(result.current.size).toBe(0)
    await waitFor(() => expect([...result.current]).toEqual([requestKeyOf(TITLE)]))
    expect(calls).toHaveLength(1)
  })

  it('leaves out a title no downloader holds', async () => {
    const { result, calls } = heldFrom({ status: null })
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(result.current.size).toBe(0)
  })
})
