import { type MediaItem, PLAYBACK_MODES, type PlaybackMode } from '@raven/core'

import type { Api } from '@/server/server'

type SourceProps = { api: Pick<Api, 'fileUrl' | 'hlsUrl'>; media: MediaItem }

/**
 * The address each way of playing reads from: the file as it is, or the server's HLS route
 * copying or converting it. Vega's `VideoPlayer` takes an HLS playlist by URL, as the spike
 * found on the virtual device, so no Media Source Extensions player sits in between.
 */
type HlsMode = Parameters<Api['hlsUrl']>[0]['mode']

// The server's HLS master for a way that copies or converts the file.
const hlsOf =
  (mode: HlsMode) =>
  ({ api, media }: SourceProps): string =>
    api.hlsUrl({ id: media.id, mode, audio: null, quality: null, access: null })

const SOURCES = {
  [PLAYBACK_MODES.direct]: ({ api, media }) => api.fileUrl({ id: media.id }),
  [PLAYBACK_MODES.remux]: hlsOf(PLAYBACK_MODES.remux),
  [PLAYBACK_MODES.transcode]: hlsOf(PLAYBACK_MODES.transcode),
} as const satisfies Record<PlaybackMode, (props: SourceProps) => string>

type SourceForProps = SourceProps & { mode: PlaybackMode }

export const sourceFor = ({ mode, ...props }: SourceForProps): string => SOURCES[mode](props)
