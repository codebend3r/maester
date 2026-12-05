import { describe, expect, it } from 'bun:test'
import {
  AUDIO_CODECS,
  CONTAINERS,
  DIRECT_PLAYS,
  PLAYBACK_MODES,
  type PlaybackPolicy,
  TRANSCODINGS,
  VIDEO_CODECS,
} from '@raven/core'
import { mediaItemFor } from '@raven/native/testing'

import { planFor } from '@/playback/plan'

const POLICY = {
  directPlay: DIRECT_PLAYS.auto,
  transcoding: TRANSCODINGS.on,
} as const satisfies PlaybackPolicy

describe('planFor on Vega', () => {
  it('plays an H.264 AAC MKV as it is, with the remux and transcode behind it', () => {
    const media = mediaItemFor({
      container: CONTAINERS.mkv,
      videoCodec: VIDEO_CODECS.h264,
      videoBitDepth: 8,
      audioCodec: AUDIO_CODECS.aac,
    })
    expect(planFor({ media, policy: POLICY }).modes[0]).toBe(PLAYBACK_MODES.direct)
  })

  it('plays 10-bit HEVC in MP4 as it is', () => {
    const media = mediaItemFor({
      container: CONTAINERS.mp4,
      videoCodec: VIDEO_CODECS.hevc,
      videoBitDepth: 10,
      audioCodec: AUDIO_CODECS.aac,
    })
    expect(planFor({ media, policy: POLICY }).modes[0]).toBe(PLAYBACK_MODES.direct)
  })

  it('converts AC-3 audio first, since only the sticks may decode it', () => {
    const media = mediaItemFor({
      container: CONTAINERS.mkv,
      videoCodec: VIDEO_CODECS.h264,
      videoBitDepth: 8,
      audioCodec: AUDIO_CODECS.ac3,
    })
    expect(planFor({ media, policy: POLICY }).modes[0]).not.toBe(PLAYBACK_MODES.direct)
  })

  it('remuxes a WebM, which the table leaves out', () => {
    const media = mediaItemFor({
      container: CONTAINERS.webm,
      videoCodec: VIDEO_CODECS.vp9,
      videoBitDepth: 8,
      audioCodec: AUDIO_CODECS.opus,
    })
    expect(planFor({ media, policy: POLICY }).modes).not.toContain(PLAYBACK_MODES.direct)
  })
})
