import { describe, expect, it } from 'bun:test'
import {
  AUDIO_CODECS,
  CONTAINERS,
  VIDEO_CODECS,
  audioCodecString,
  containerMimeType,
  videoCodecString,
} from '@/playback'
import { DIRECT_PLAYS, PLAYBACK_MODES, TRANSCODINGS } from '@/contract'
import { type PlayTable, planOnSupport, playSupportOf } from '@/playTable'
import { mediaItem } from '@/test/fixtures'

const TABLE = {
  containers: [CONTAINERS.mp4],
  videoCodecs: { [VIDEO_CODECS.h264]: [8], [VIDEO_CODECS.hevc]: [8, 10] },
  audioCodecs: [AUDIO_CODECS.aac, AUDIO_CODECS.ac3],
  maybes: [AUDIO_CODECS.ac3],
} as const satisfies PlayTable

type MimeProps = { container: string; video: string; bitDepth: number; audio: string }

const mime = ({ container, video, bitDepth, audio }: MimeProps): string =>
  `${containerMimeType(container)}; codecs="${videoCodecString({ codec: video, bitDepth })},${audioCodecString(audio)}"`

describe('playSupportOf', () => {
  const support = playSupportOf(TABLE)

  it('plays a file whose container and every codec are in the table', () => {
    const asked = mime({
      container: CONTAINERS.mp4,
      video: VIDEO_CODECS.hevc,
      bitDepth: 10,
      audio: AUDIO_CODECS.aac,
    })
    expect(support.canPlay(asked)).toBe(true)
    expect(support.canStream(asked)).toBe(true)
  })

  it('refuses a container or a bit depth the table leaves out', () => {
    expect(
      support.canPlay(
        mime({
          container: CONTAINERS.mkv,
          video: VIDEO_CODECS.h264,
          bitDepth: 8,
          audio: AUDIO_CODECS.aac,
        }),
      ),
    ).toBe(false)
    expect(
      support.canPlay(
        mime({
          container: CONTAINERS.mp4,
          video: VIDEO_CODECS.h264,
          bitDepth: 10,
          audio: AUDIO_CODECS.aac,
        }),
      ),
    ).toBe(false)
  })

  it('counts a maybe as a yes, and as a no once only sure answers count', () => {
    const asked = mime({
      container: CONTAINERS.mp4,
      video: VIDEO_CODECS.h264,
      bitDepth: 8,
      audio: AUDIO_CODECS.ac3,
    })
    expect(support.canPlay(asked)).toBe(true)
    expect(support.canPlaySurely(asked)).toBe(false)
  })
})

describe('planOnSupport', () => {
  const support = playSupportOf(TABLE)
  const policy = { directPlay: DIRECT_PLAYS.auto, transcoding: TRANSCODINGS.on } as const
  const maybe = mediaItem({
    container: CONTAINERS.mp4,
    videoCodec: VIDEO_CODECS.h264,
    videoBitDepth: 8,
    audioCodec: AUDIO_CODECS.ac3,
  })

  it('starts a maybe at the remux unless the viewer tries maybes', () => {
    const plan = (shouldTryMaybes: boolean) =>
      planOnSupport({ media: maybe, support, policy, shouldTryMaybes }).modes[0]
    expect(plan(false)).toBe(PLAYBACK_MODES.remux)
    expect(plan(true)).toBe(PLAYBACK_MODES.direct)
  })

  it('tries a maybe as it is when nothing sure is left', () => {
    const plan = planOnSupport({
      media: maybe,
      support,
      policy: { ...policy, transcoding: TRANSCODINGS.off },
      shouldTryMaybes: false,
    })
    expect(plan.modes).toEqual([PLAYBACK_MODES.direct])
  })
})
