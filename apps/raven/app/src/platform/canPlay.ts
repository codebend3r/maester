import {
  AUDIO_CODECS,
  CONTAINERS,
  HLS_COPY_AUDIO,
  type PlaySupport,
  type PlayTable,
  VIDEO_CODECS,
  playSupportOf,
} from '@raven/core'

import { APP_PLATFORMS, type AppPlatform } from '@/platform/platform'

/**
 * AVPlayer on iPhone, iPad and Apple TV: MP4 and MOV holding 8-bit H.264 or HEVC at any
 * depth, with the audio the HLS route copies, which is the audio AVPlayer decodes. It has no
 * High 10 decoder, and a remux copies the same video, so `canStream` refuses 10-bit H.264 as
 * well and the plan goes straight to the transcode. HEVC in MP4 or MOV (one MIME type, the same
 * ISO format) is a maybe, since AVPlayer refuses it under the `hev1` tag and the index does not
 * keep the tag: tried as it is, a refusal steps down to the remux, which re-tags it `hvc1`.
 */
const APPLE = {
  containers: [CONTAINERS.mp4, CONTAINERS.mov],
  videoCodecs: { [VIDEO_CODECS.h264]: [8], [VIDEO_CODECS.hevc]: [8, 10] },
  audioCodecs: HLS_COPY_AUDIO,
  maybes: [VIDEO_CODECS.hevc],
} as const satisfies PlayTable

/**
 * ExoPlayer on Android TV and Android phones, which reads MKV and WebM as well as MP4 and MOV
 * and decodes H.264, HEVC, AV1 and VP9; it starts generous and narrows from what fails in use.
 * H.264 is 8-bit only, as on Apple: few TVs or phones have a High 10 decoder, and a remux copies
 * the same video. DTS and TrueHD are sure: the patched player decodes them with FFmpeg where the
 * device's own decoders do not, as Jellyfin's does, so a UHD Blu-ray remux plays as it is.
 */
const EXOPLAYER = {
  containers: [CONTAINERS.mkv, CONTAINERS.mp4, CONTAINERS.mov, CONTAINERS.webm],
  videoCodecs: {
    [VIDEO_CODECS.h264]: [8],
    [VIDEO_CODECS.hevc]: [8, 10],
    [VIDEO_CODECS.av1]: [8, 10],
    [VIDEO_CODECS.vp9]: [8, 10],
  },
  audioCodecs: [
    AUDIO_CODECS.aac,
    AUDIO_CODECS.ac3,
    AUDIO_CODECS.eac3,
    AUDIO_CODECS.opus,
    AUDIO_CODECS.vorbis,
    AUDIO_CODECS.flac,
    AUDIO_CODECS.mp3,
    AUDIO_CODECS.dts,
    AUDIO_CODECS.truehd,
  ],
  maybes: [],
} as const satisfies PlayTable

const PLAY_TABLES: Record<AppPlatform, PlayTable> = {
  [APP_PLATFORMS.ios]: APPLE,
  [APP_PLATFORMS.tvos]: APPLE,
  [APP_PLATFORMS.androidTv]: EXOPLAYER,
  [APP_PLATFORMS.androidPhone]: EXOPLAYER,
}

/**
 * What `planPlayback` asks this platform. React Native has no `canPlayType`, so the answers
 * come from a table. The app converts through the server's HLS route, never Media Source
 * Extensions: fragmented MP4 (`streamMimeType`'s `video/mp4`) with the video copied or made
 * H.264, and the audio copied or made E-AC-3, which both tables play but for ALAC on Android
 * TV. A stream plays, then, where its video plays in MP4, which is what `canPlay` answers for
 * that string: both tables play MP4 and the stereo AAC `streamMimeType` names, so the audio
 * never refuses one. A maybe never refuses a stream either: a remux re-tags HEVC `hvc1`, and
 * its audio is copied or made E-AC-3.
 */
export const canPlayFor = (platform: AppPlatform): PlaySupport =>
  playSupportOf(PLAY_TABLES[platform])
