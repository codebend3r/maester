import { describe, expect, it, mock } from 'bun:test'
import { DEFAULT_PLAYBACK_SETTINGS, type TicketedOrigin } from '@raven/core'
import { QueryClient } from '@tanstack/react-query'
import { api } from '@/test/api'
import { playerQueriesFor } from '@/lib/playerQueries'
import { KEY_PREFIXES } from '@/query/keys'

const DEFAULT_PLAYBACK_STATE = {
  settings: DEFAULT_PLAYBACK_SETTINGS,
  effective: { encoder: 'software', tonemapAvailable: true },
} as const

describe('playerQueriesFor', () => {
  it('uses the supplied client while sharing the browser cache and invalidation keys', async () => {
    const tracks = { audio: [], subtitles: [], defaultAudio: null, frameRate: null }
    const client = {
      ...api,
      getTracks: mock(async () => tracks),
      getStreams: mock(async () => ({ video: null, audio: [] })),
      getSubtitles: mock(async () => []),
      getPlaybackSettings: mock(async () => DEFAULT_PLAYBACK_STATE),
    }
    const queries = playerQueriesFor(client)
    const cache = new QueryClient()
    const input = { id: 7, trackId: 'embedded-0', window: 0 }
    expect(queries.tracks(7).queryKey.slice(0, 2)).toEqual(KEY_PREFIXES.media(7))
    expect(queries.streams(7).queryKey.slice(0, 2)).toEqual(KEY_PREFIXES.media(7))
    expect(queries.subtitles(input).queryKey.slice(0, 2)).toEqual(KEY_PREFIXES.media(7))
    await cache.fetchQuery(queries.tracks(7))
    await cache.fetchQuery(queries.streams(7))
    await cache.fetchQuery(queries.subtitles(input))
    await cache.fetchQuery(queries.playbackSettings)
    expect(client.getTracks).toHaveBeenCalledWith(7)
    expect(client.getStreams).toHaveBeenCalledWith(7)
    // A browser's cookie carries the access, so no ticket goes with the request.
    expect(client.getSubtitles).toHaveBeenCalledWith({ ...input, access: null })
    expect(client.getPlaybackSettings).toHaveBeenCalledTimes(1)
    expect(cache.getQueryData(queries.tracks(7).queryKey)).toEqual(tracks)
    await cache.invalidateQueries({ queryKey: queries.tracks(7).queryKey })
    expect(cache.getQueryState(queries.tracks(7).queryKey)?.isInvalidated).toBe(true)
    cache.clear()
  })

  it('reads the ticket for each subtitle window where the client hands one', async () => {
    const access = {
      origin: { url: 'https://raven.home.example' },
      ticket: 'abc.def',
    } as const satisfies TicketedOrigin
    const client = { ...api, getSubtitles: mock(async () => []) }
    const queries = playerQueriesFor(client)
    const cache = new QueryClient()
    const input = { id: 7, trackId: 'embedded-0', window: 0 }
    await cache.fetchQuery(queries.subtitles({ ...input, readAccess: async () => access }))
    expect(client.getSubtitles).toHaveBeenCalledWith({ ...input, access })
    cache.clear()
  })

  it('reads a picture track under its own key, with the ticket where the client hands one', async () => {
    const access = {
      origin: { url: 'https://raven.home.example' },
      ticket: 'abc.def',
    } as const satisfies TicketedOrigin
    const client = { ...api, getPictureSubtitles: mock(async () => []) }
    const queries = playerQueriesFor(client)
    const cache = new QueryClient()
    const input = { id: 7, trackId: 'embedded-2', window: 0 }
    expect(queries.pictureSubtitles(input).queryKey).not.toEqual(queries.subtitles(input).queryKey)
    await cache.fetchQuery(queries.pictureSubtitles(input))
    expect(client.getPictureSubtitles).toHaveBeenCalledWith({ ...input, access: null })
    await cache.fetchQuery(
      queries.pictureSubtitles({ ...input, window: 1, readAccess: async () => access }),
    )
    expect(client.getPictureSubtitles).toHaveBeenCalledWith({ ...input, window: 1, access })
    cache.clear()
  })
})
