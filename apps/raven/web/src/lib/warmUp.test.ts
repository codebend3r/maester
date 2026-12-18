import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { HLS_WARM_KINDS, type MediaMarkers, type MediaTracks, PLAYBACK_MODES } from '@raven/core'
import { markersQuery, mediaQuery, playbackSettingsQuery, tracksQuery } from '@/lib/queries'
import { queryClient } from '@/lib/queryClient'
import { warmWatch } from '@/lib/warmUp'
import { streamWarmUps } from '@/player/streamWarmUps'
import { resetBrowserSupport, setBrowserSupport, setStreamSupport } from '@/test/canPlay'
import { mediaItem } from '@/test/fixtures'
import { DEFAULT_PLAYBACK_STATE } from '@/test/render'

const FETCH_STATUSES = { fetching: 'fetching' } as const
const MEDIA = mediaItem({ id: 7, position: 0 })
const NO_TRACKS: MediaTracks = { audio: [], subtitles: [], defaultAudio: null, frameRate: null }
const NO_MARKERS: MediaMarkers = { credits: null, intro: null, chapters: [] }

// The watch page's reads, answered already, so a warm-up goes straight to the stream.
const seedWatch = () => {
  queryClient.setQueryData(mediaQuery(MEDIA.id).queryKey, MEDIA)
  queryClient.setQueryData(tracksQuery(MEDIA.id).queryKey, NO_TRACKS)
  queryClient.setQueryData(markersQuery(MEDIA.id).queryKey, NO_MARKERS)
  queryClient.setQueryData(playbackSettingsQuery.queryKey, DEFAULT_PLAYBACK_STATE)
}

describe('warmWatch', () => {
  afterEach(() => {
    queryClient.clear()
    resetBrowserSupport()
  })

  it('asks for everything the watch page reads before the first frame', () => {
    warmWatch({ mediaId: 7, at: null }).catch(() => undefined)
    const asked = [mediaQuery(7), tracksQuery(7), markersQuery(7), playbackSettingsQuery].map(
      ({ queryKey }) => queryClient.getQueryState(queryKey)?.fetchStatus ?? null,
    )
    expect(asked).toEqual(Array.from({ length: 4 }, () => FETCH_STATUSES.fetching))
  })

  it('starts nothing on the server for a file the browser plays as it is', async () => {
    seedWatch()
    const fetch = spyOn(globalThis, 'fetch')
    await warmWatch({ mediaId: MEDIA.id, at: null })
    expect(
      fetch.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('/stream')),
    ).toEqual([])
    fetch.mockRestore()
  })

  it('lets go of a stream a server that holds nothing sends instead', async () => {
    seedWatch()
    setBrowserSupport(() => false)
    setStreamSupport(() => true)
    const fetch = spyOn(globalThis, 'fetch').mockResolvedValue(new Response('bytes'))
    await warmWatch({ mediaId: MEDIA.id, at: null })
    const [, init] = fetch.mock.calls[0] ?? []
    fetch.mockRestore()
    expect(init?.signal?.aborted).toBe(true)
  })

  it('holds a converted stream the player first asks for alike', async () => {
    seedWatch()
    setBrowserSupport(() => false)
    setStreamSupport(() => true)
    const fetch = spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }))
    await warmWatch({ mediaId: MEDIA.id, at: null })
    const [asked] = fetch.mock.calls.map(([url]) => String(url))
    fetch.mockRestore()
    expect(asked).toContain('prepare=')
    const mode = asked?.includes(`mode=${PLAYBACK_MODES.remux}`)
      ? PLAYBACK_MODES.remux
      : PLAYBACK_MODES.transcode
    const claim = streamWarmUps.claim({
      mediaId: MEDIA.id,
      mode,
      audio: null,
      burn: null,
      quality: null,
      start: 0,
    })
    expect(claim?.kind).toBe(HLS_WARM_KINDS.prepared)
  })
})
