import { describe, expect, it } from 'bun:test'
import {
  ACCESS_REFUSALS,
  createApiClient,
  HLS_PARAMS,
  HLS_WARM_KINDS,
  MEDIA_ORIGIN_KINDS,
  MEDIA_TICKET_PARAM,
  PLAYBACK_MODES,
  WARM_CLAIM_MS,
} from '@raven/core'
import { mediaItemFor } from '@raven/native/testing'

import type { AccessOutcome } from '@/player/mediaAccess'
import { sourceFor } from '@/player/sources'
import { warmUpsFor } from '@/player/warmUps'

const ORIGIN = 'http://127.0.0.1:8490'

const api = createApiClient({
  baseUrl: ORIGIN,
  fetch: () => Promise.reject(new Error('no network in tests')),
})

describe('sourceFor', () => {
  const media = mediaItemFor({})

  it('reads the file as it is for direct play', () => {
    expect(sourceFor({ api, media, mode: PLAYBACK_MODES.direct, start: 0, access: null })).toBe(
      api.fileUrl({ id: media.id }),
    )
  })

  it("reads the server's HLS route for a remux and a transcode", () => {
    expect(
      sourceFor({ api, media, mode: PLAYBACK_MODES.remux, start: 0, access: null }),
    ).toStartWith(ORIGIN)
    expect(sourceFor({ api, media, mode: PLAYBACK_MODES.remux, start: 0, access: null })).not.toBe(
      sourceFor({ api, media, mode: PLAYBACK_MODES.transcode, start: 0, access: null }),
    )
  })

  it("opens the video by the signed-in account's ticket, from the origin it names", () => {
    const access = { origin: { kind: MEDIA_ORIGIN_KINDS.public, url: ORIGIN }, ticket: 'account.t' }
    const uris = Object.values(PLAYBACK_MODES).map((mode) =>
      sourceFor({ api, media, mode, start: 0, access }),
    )
    expect(uris.filter((uri) => uri.includes(`${MEDIA_TICKET_PARAM}=account.t`))).toEqual(uris)
  })

  it("names where a stream opens, and a warm-up's key, but neither for the file", () => {
    const warm = { kind: HLS_WARM_KINDS.prepared, key: 'warm-key-0123456789' }
    const stream = sourceFor({
      api,
      media,
      mode: PLAYBACK_MODES.remux,
      start: 1312,
      access: null,
      warm,
    })
    expect(stream).toContain(`${HLS_PARAMS.start}=1312`)
    expect(stream).toContain(`${HLS_PARAMS.prepared}=${warm.key}`)
    expect(
      sourceFor({ api, media, mode: PLAYBACK_MODES.direct, start: 1312, access: null, warm }),
    ).toBe(api.fileUrl({ id: media.id }))
  })
})

describe('warmUpsFor', () => {
  const warming = (read: AccessOutcome = { ok: true, access: null }) => {
    const opened: string[] = []
    const clock = { now: 1_000 }
    const warmUps = warmUpsFor({
      api,
      readAccess: async () => read,
      open: async (uri) => {
        opened.push(uri)
      },
      now: () => clock.now,
      newKey: () => 'warm-key-0123456789',
    })
    return { opened, clock, ...warmUps }
  }
  const media = mediaItemFor({ position: 600 })

  it('opens a stream from where it resumes, held for the player that claims it once', async () => {
    const { opened, warm, claimOf } = warming()
    await warm({ media, mode: PLAYBACK_MODES.remux })
    expect(opened[0]).toContain(`${HLS_PARAMS.prepare}=warm-key-0123456789`)
    expect(opened[0]).toContain(`${HLS_PARAMS.start}=600`)
    const claim = { media, mode: PLAYBACK_MODES.remux, start: 600 }
    expect(claimOf(claim)).toEqual({ kind: HLS_WARM_KINDS.prepared, key: 'warm-key-0123456789' })
    expect(claimOf(claim)).toBeNull()
  })

  it("asks by the signed-in account's ticket, and readies nothing the server refuses", async () => {
    const access = { origin: { kind: MEDIA_ORIGIN_KINDS.public, url: ORIGIN }, ticket: 'account.t' }
    const granted = warming({ ok: true, access })
    await granted.warm({ media, mode: PLAYBACK_MODES.remux })
    expect(granted.opened[0]).toContain(`${MEDIA_TICKET_PARAM}=account.t`)

    const refused = warming({ ok: false, reason: ACCESS_REFUSALS.locked, message: 'Locked.' })
    await refused.warm({ media, mode: PLAYBACK_MODES.remux })
    expect(refused.opened).toEqual([])
    expect(refused.claimOf({ media, mode: PLAYBACK_MODES.remux, start: 600 })).toBeNull()
  })

  it('readies nothing for the file, and claims nothing stale or asked otherwise', async () => {
    const { opened, clock, warm, claimOf } = warming()
    await warm({ media, mode: PLAYBACK_MODES.direct })
    expect(opened).toEqual([])
    await warm({ media, mode: PLAYBACK_MODES.remux })
    expect(claimOf({ media, mode: PLAYBACK_MODES.transcode, start: 600 })).toBeNull()
    await warm({ media, mode: PLAYBACK_MODES.remux })
    clock.now += WARM_CLAIM_MS
    expect(claimOf({ media, mode: PLAYBACK_MODES.remux, start: 600 })).toBeNull()
  })
})
