import {
  type HlsWarm,
  type MediaAccess,
  type MediaItem,
  PLAYBACK_MODES,
  type PlaybackMode,
  type StreamQuality,
} from '@raven/core'

import type { Api } from '@/server/server'

type SourceProps = {
  api: Pick<Api, 'fileUrl' | 'hlsUrl'>
  media: MediaItem
  // Where the video opens, in seconds: a stream's session converts from there first.
  start: number
  // The ticket that opens the video for the signed-in account; null on a server that asks for none.
  access: MediaAccess | null
  // A warm-up the master holds a session for, or claims; null or left out for neither.
  warm?: HlsWarm | null
  // The size a transcode is held to; null or left out for the server's own.
  quality?: StreamQuality | null
}

/**
 * The address each way of playing reads from: the file as it is, or the server's HLS route
 * copying or converting it. Vega's `VideoPlayer` takes an HLS playlist by URL, as the spike
 * found on the virtual device, so no Media Source Extensions player sits in between.
 */
type HlsMode = Parameters<Api['hlsUrl']>[0]['mode']

// The server's HLS master for a way that copies or converts the file.
const hlsOf =
  (mode: HlsMode) =>
  ({ api, media, start, access, warm = null, quality = null }: SourceProps): string =>
    api.hlsUrl({ id: media.id, mode, audio: null, quality, access, start, warm })

const SOURCES = {
  [PLAYBACK_MODES.direct]: ({ api, media, access }) => api.fileUrl({ id: media.id, access }),
  [PLAYBACK_MODES.remux]: hlsOf(PLAYBACK_MODES.remux),
  [PLAYBACK_MODES.transcode]: hlsOf(PLAYBACK_MODES.transcode),
} as const satisfies Record<PlaybackMode, (props: SourceProps) => string>

type SourceForProps = SourceProps & { mode: PlaybackMode }

export const sourceFor = ({ mode, ...props }: SourceForProps): string => SOURCES[mode](props)
