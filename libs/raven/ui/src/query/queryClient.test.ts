import { describe, expect, it } from 'bun:test'
import { ApiError, MEDIA_SORTS } from '@raven/core'
import { createQueryClient, queryKeys, wholeListings } from '@/query/queryClient'
import { playerQueriesFor } from '@/lib/playerQueries'
import { playerQueryKeys } from '@/lib/playerQueryKeys'
import { recordingApi } from '@/test/recordingApi'

describe('the retry policy', () => {
  it('gives up at once on a 404 and tries anything else once more', () => {
    const retry = createQueryClient().getDefaultOptions().queries?.retry ?? null
    const retries = (error: Error) =>
      typeof retry === 'function' ? [0, 1].map((failures) => retry(failures, error)) : []
    expect(retries(new ApiError({ status: 404, message: 'Gone' }))).toEqual([false, false])
    expect(retries(new ApiError({ status: 500, message: 'Broke' }))).toEqual([true, false])
  })
})

describe('shared player query keys', () => {
  it('keeps player caches reachable by the web invalidation keys', async () => {
    const client = createQueryClient()
    const { api } = recordingApi({ body: null })
    const queries = playerQueriesFor(api)
    const input = { id: 7, trackId: 'embedded-0', window: 0 }
    expect(queryKeys.mediaTracks).toBe(playerQueryKeys.mediaTracks)
    expect(queryKeys.subtitles).toBe(playerQueryKeys.subtitles)
    expect(queryKeys.playbackSettings).toBe(playerQueryKeys.playbackSettings)
    expect(queryKeys.mediaTracks(7)).toEqual(queries.tracks(7).queryKey)
    expect(queryKeys.subtitles(input)).toEqual(queries.subtitles(input).queryKey)
    expect(queryKeys.playbackSettings).toEqual(queries.playbackSettings.queryKey)
    client.setQueryData(queries.tracks(7).queryKey, {
      audio: [],
      subtitles: [],
      defaultAudio: null,
      frameRate: null,
    })
    client.setQueryData(queries.subtitles(input).queryKey, [])
    await client.invalidateQueries({ queryKey: queryKeys.mediaItem(7) })
    expect(client.getQueryState(queries.tracks(7).queryKey)?.isInvalidated).toBe(true)
    expect(client.getQueryState(queries.subtitles(input).queryKey)?.isInvalidated).toBe(true)
    client.clear()
  })
})

describe("a library's listing keys", () => {
  it('files the pages and the index under the listing, so what reads it again reads them again, yet apart from the whole list', () => {
    const client = createQueryClient()
    const listing = { libraryId: 2, search: '', sort: MEDIA_SORTS.title, seed: 0 }
    const keys = [
      queryKeys.media(listing),
      queryKeys.mediaPage({ ...listing, offset: 60 }),
      queryKeys.mediaIndex(listing),
      queryKeys.shows(listing),
      queryKeys.showPage({ ...listing, offset: 0 }),
      queryKeys.showIndex(listing),
    ]
    keys.forEach((queryKey) => client.setQueryData(queryKey, []))
    const found = (filters: Parameters<typeof client.getQueriesData>[0]) =>
      client.getQueriesData(filters).map(([queryKey]) => queryKey)
    expect(found({ queryKey: queryKeys.mediaLists(2) })).toHaveLength(3)
    expect(found({ queryKey: queryKeys.showLists(2) })).toHaveLength(3)
    expect(found(wholeListings(queryKeys.mediaLists(2)))).toEqual([queryKeys.media(listing)])
    expect(found(wholeListings(queryKeys.showLists(2)))).toEqual([queryKeys.shows(listing)])
    expect(found({ queryKey: queryKeys.libraries })).toHaveLength(keys.length)
  })
})
