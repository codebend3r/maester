import { type AlbumSummary, type Track, formatBytes } from '@raven/core'
import { DEVICE_AUDIO_PLATFORM } from '@raven/native'
import {
  COVER_TILE_COPY,
  DOWNLOAD_BUTTON_COPY,
  DOWNLOAD_QUEUE_COPY,
  KIT_COPY,
  WREN_ICONS,
} from '@raven/wren'
import type { ComponentProps } from 'react'

import { DOWNLOAD_SOURCES, downloadSizeOf } from '@/downloads/downloadEntries'
import { percentOf } from '@/downloads/downloadProgress'
import { DOWNLOAD_PROGRESS } from '@/downloads/downloadViews'
import { useCollectionDownload } from '@/downloads/useCollectionDownload'
import { useWrenTheme, WrenIcon } from '@/theme/wrenTheme'
import { SIZE } from '@/theme/wrenTokens'
import { ActionTile } from '@/ui/ActionTile'
import { ProgressRing } from '@/ui/ProgressRing'

type DownloadTileProps = {
  serverId: string
  album: AlbumSummary
  // The album's songs, or null until its page is read.
  tracks: readonly Track[] | null
  // Opens the queue, which says how far each song has come.
  onQueue: () => void
}

type TileOfState = Omit<ComponentProps<typeof ActionTile>, 'isWaiting'>

const NO_TRACKS: readonly Track[] = []

/**
 * An album's download in its held cover's sheet: Download over its size, a ring and its percent
 * while it comes down, then Downloaded, which a press removes, or Retry when a song failed.
 */
export function DownloadTile({ serverId, album, tracks, onQueue }: DownloadTileProps) {
  const { colors } = useWrenTheme()
  const songs = tracks ?? NO_TRACKS
  const { progress, share, download, remove } = useCollectionDownload({
    serverId,
    tracks: songs,
    collection: { kind: DOWNLOAD_SOURCES.album, album },
  })
  const size = formatBytes(
    downloadSizeOf({ album, tracks: songs, audioPlatform: DEVICE_AUDIO_PLATFORM }),
  )
  const tiles = {
    [DOWNLOAD_PROGRESS.none]: {
      glyph: (
        <WrenIcon color={colors.accentText} name={WREN_ICONS.download} size={SIZE.largeIcon} />
      ),
      label: DOWNLOAD_BUTTON_COPY.download,
      line: size,
      spoken: KIT_COPY.labelled({ label: DOWNLOAD_BUTTON_COPY.download, value: size }),
      onPress: download,
    },
    [DOWNLOAD_PROGRESS.downloading]: {
      glyph: <ProgressRing share={share} size={SIZE.largeIcon} />,
      label: DOWNLOAD_QUEUE_COPY.percent(percentOf(share)),
      line: DOWNLOAD_BUTTON_COPY.progress(progress),
      spoken: DOWNLOAD_BUTTON_COPY.downloading(progress),
      onPress: onQueue,
    },
    [DOWNLOAD_PROGRESS.done]: {
      glyph: (
        <WrenIcon color={colors.accentText} name={WREN_ICONS.downloaded} size={SIZE.largeIcon} />
      ),
      label: DOWNLOAD_BUTTON_COPY.downloaded,
      line: COVER_TILE_COPY.tapToRemove,
      spoken: DOWNLOAD_BUTTON_COPY.remove,
      onPress: remove,
    },
    [DOWNLOAD_PROGRESS.failed]: {
      glyph: <WrenIcon color={colors.accentText} name={WREN_ICONS.alert} size={SIZE.largeIcon} />,
      label: DOWNLOAD_BUTTON_COPY.retryShort,
      line: COVER_TILE_COPY.failed,
      spoken: DOWNLOAD_BUTTON_COPY.retry,
      onPress: download,
    },
  } as const satisfies Record<typeof progress.kind, TileOfState>
  return <ActionTile {...tiles[progress.kind]} isWaiting={tracks === null} />
}
