import { describe, expect, it } from 'bun:test'
import { createApiClient, PLAYBACK_MODES } from '@raven/core'
import { mediaItemFor } from '@raven/native/testing'

import { sourceFor } from '@/player/sources'

const ORIGIN = 'http://127.0.0.1:8490'

const api = createApiClient({
  baseUrl: ORIGIN,
  fetch: () => Promise.reject(new Error('no network in tests')),
})

describe('sourceFor', () => {
  const media = mediaItemFor({})

  it('reads the file as it is for direct play', () => {
    expect(sourceFor({ api, media, mode: PLAYBACK_MODES.direct })).toBe(
      api.fileUrl({ id: media.id }),
    )
  })

  it("reads the server's HLS route for a remux and a transcode", () => {
    expect(sourceFor({ api, media, mode: PLAYBACK_MODES.remux })).toStartWith(ORIGIN)
    expect(sourceFor({ api, media, mode: PLAYBACK_MODES.remux })).not.toBe(
      sourceFor({ api, media, mode: PLAYBACK_MODES.transcode }),
    )
  })
})
