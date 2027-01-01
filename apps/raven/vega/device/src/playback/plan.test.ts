import { describe, expect, it } from 'bun:test'
import {
  AUDIO_CODECS,
  CONTAINERS,
  DEFAULT_PLAYBACK_SETTINGS,
  MAX_HEIGHTS,
  type MediaItem,
  PLAYBACK_MODES,
  type PlaybackSettings,
  TRANSCODINGS,
  VIDEO_CODECS,
  VIDEO_QUALITIES,
} from '@raven/core'
import { mediaItemFor } from '@raven/native/testing'

import { type PlaybackPrefs, planFor, wayOf } from '@/playback/plan'
import { DEFAULT_DEVICE_CHOICES } from '@/prefs/deviceChoices'

const PREFS: PlaybackPrefs = { ...DEFAULT_DEVICE_CHOICES, videoQuality: VIDEO_QUALITIES.highest }

type PlannedProps = {
  media: MediaItem
  prefs?: Partial<PlaybackPrefs>
  settings?: Partial<PlaybackSettings>
}

const planned = ({ media, prefs, settings }: PlannedProps) =>
  planFor({
    media,
    settings: { ...DEFAULT_PLAYBACK_SETTINGS, ...settings },
    prefs: { ...PREFS, ...prefs },
  })

// A 4K film this TV plays as it is.
const FILM = mediaItemFor({
  container: CONTAINERS.mkv,
  videoCodec: VIDEO_CODECS.h264,
  videoBitDepth: 8,
  audioCodec: AUDIO_CODECS.aac,
  width: 3840,
  height: 2160,
})

// The same with the sound only the sticks may decode.
const MAYBE = { ...FILM, audioCodec: AUDIO_CODECS.ac3 }

// A file nothing but a transcode plays here.
const FOREIGN = { ...FILM, videoCodec: 'mpeg2video', container: 'avi' }

describe('planFor on Vega', () => {
  it('plays an H.264 AAC MKV as it is, with the remux and transcode behind it', () => {
    expect(planned({ media: FILM }).modes[0]).toBe(PLAYBACK_MODES.direct)
  })

  it('plays 10-bit HEVC in MP4 as it is', () => {
    const media = {
      ...FILM,
      container: CONTAINERS.mp4,
      videoCodec: VIDEO_CODECS.hevc,
      videoBitDepth: 10,
    }
    expect(planned({ media }).modes[0]).toBe(PLAYBACK_MODES.direct)
  })

  it('remuxes a WebM, which the table leaves out', () => {
    const media = {
      ...FILM,
      container: CONTAINERS.webm,
      videoCodec: VIDEO_CODECS.vp9,
      audioCodec: AUDIO_CODECS.opus,
    }
    expect(planned({ media }).modes).not.toContain(PLAYBACK_MODES.direct)
  })
})

describe("planFor by this TV's Settings", () => {
  it('converts AC-3 audio first, until the original file is asked for first', () => {
    expect(planned({ media: MAYBE }).modes[0]).not.toBe(PLAYBACK_MODES.direct)
    const prefs = { shouldPreferDirectPlay: true }
    expect(planned({ media: MAYBE, prefs }).modes[0]).toBe(PLAYBACK_MODES.direct)
  })

  it('starts a larger file converted down to the video quality, and a smaller one as it is', () => {
    const settings = { maxHeight: MAX_HEIGHTS.uhd }
    const plan = planned({ media: FILM, settings, prefs: { videoQuality: VIDEO_QUALITIES.p720 } })
    const [first] = plan.modes
    expect(first).toBe(PLAYBACK_MODES.transcode)
    expect(wayOf({ plan, mode: PLAYBACK_MODES.transcode }).quality).not.toBeNull()
    expect(wayOf({ plan, mode: PLAYBACK_MODES.direct }).quality).toBeNull()
    const whole = planned({ media: FILM, settings, prefs: { videoQuality: VIDEO_QUALITIES.p2160 } })
    expect(whole.modes[0]).toBe(PLAYBACK_MODES.direct)
    expect(whole.preferred).toBeNull()
  })

  it('never converts while conversion is off here, whatever quality was chosen', () => {
    const prefs = { isTranscodeAllowed: false, videoQuality: VIDEO_QUALITIES.p480 }
    const plan = planned({ media: FILM, prefs })
    expect(plan.modes[0]).toBe(PLAYBACK_MODES.direct)
    expect(plan.modes).not.toContain(PLAYBACK_MODES.transcode)
  })

  it('says when this TV alone keeps a video from playing, and not when the server would too', () => {
    const prefs = { isTranscodeAllowed: false }
    expect(planned({ media: FOREIGN })).toMatchObject({ isHeldBackHere: false })
    expect(planned({ media: FOREIGN, prefs })).toMatchObject({ modes: [], isHeldBackHere: true })
    const settings = { transcoding: TRANSCODINGS.off }
    expect(planned({ media: FOREIGN, prefs, settings })).toMatchObject({
      modes: [],
      isHeldBackHere: false,
    })
  })
})
