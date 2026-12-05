import { AUDIO_CODECS, CONTAINERS, type PlayTable, VIDEO_CODECS } from '@raven/core'

/**
 * Vega's media pipeline behind `@amazon-devices/react-native-w3cmedia`'s `VideoPlayer`, given a
 * URL. On the Vega Virtual Device it played MP4 holding H.264 and 10-bit HEVC, MKV holding H.264
 * with AAC, and an HLS playlist; AC-3 stalled in MKV and in MP4 alike, with no error, where the
 * Fire TV sticks decode Dolby audio or pass it through, so AC-3 and E-AC-3 are maybes until a
 * stick confirms them, as are AV1 and VP9, which only some sticks decode.
 */
export const VEGA_PLAY_TABLE = {
  containers: [CONTAINERS.mp4, CONTAINERS.mov, CONTAINERS.mkv],
  videoCodecs: {
    [VIDEO_CODECS.h264]: [8],
    [VIDEO_CODECS.hevc]: [8, 10],
    [VIDEO_CODECS.av1]: [8, 10],
    [VIDEO_CODECS.vp9]: [8, 10],
  },
  audioCodecs: [AUDIO_CODECS.aac, AUDIO_CODECS.mp3, AUDIO_CODECS.ac3, AUDIO_CODECS.eac3],
  maybes: [VIDEO_CODECS.av1, VIDEO_CODECS.vp9, AUDIO_CODECS.ac3, AUDIO_CODECS.eac3],
} as const satisfies PlayTable
