import { DOWNLOAD_TARGET_KINDS, type DownloadTarget, type MediaItem } from '@raven/core'
import type { ComponentType } from 'react'
import { DOWNLOAD_BUTTON_COPY } from '@/components/DownloadButton/copy'
import {
  DOWNLOAD_WAYS,
  type DownloadWay,
  openInRaven,
  useAskDownload,
  useDownloadWay,
} from '@/components/DownloadButton/downloadWay'
import { MenuItem } from '@/components/MediaMenu/MenuItem'
import { COMMON_COPY } from '@/lib/copy'
import { handled } from '@/lib/handled'

type DownloadItemViewProps = {
  target: DownloadTarget
  // Shuts the menu once the entry is chosen.
  onChosen: () => void
}

// Where the page keeps downloads: the host reads the file and asks before it downloads.
const HostDownloadItem = ({ target, onChosen }: DownloadItemViewProps) => {
  const { ask } = useAskDownload({ target })
  return (
    <MenuItem
      icon="download"
      label={COMMON_COPY.download}
      onClick={() => {
        onChosen()
        handled(ask())
      }}
    />
  )
}

// In a browser that keeps none of its own: the installed Raven downloads it.
const LinkDownloadItem = ({ target, onChosen }: DownloadItemViewProps) => (
  <MenuItem
    icon="download"
    label={DOWNLOAD_BUTTON_COPY.downloadToRaven}
    onClick={() => {
      onChosen()
      openInRaven({ target })
    }}
  />
)

const NoDownloadItem = () => null

// A file the page cannot keep, or one with nowhere to go, has no entry; its page says why.
const DOWNLOAD_ITEM_VIEWS = {
  [DOWNLOAD_WAYS.host]: HostDownloadItem,
  [DOWNLOAD_WAYS.link]: LinkDownloadItem,
  [DOWNLOAD_WAYS.unsupported]: NoDownloadItem,
  [DOWNLOAD_WAYS.none]: NoDownloadItem,
} as const satisfies Record<DownloadWay, ComponentType<DownloadItemViewProps>>

type DownloadItemProps = { media: MediaItem; onChosen: () => void }

/**
 * Download for the card's own file, as its page's button downloads it: the only way to keep a
 * file with no page (a home video, a library matched to nothing).
 */
export const DownloadItem = ({ media, onChosen }: DownloadItemProps) => {
  const target: DownloadTarget = { kind: DOWNLOAD_TARGET_KINDS.media, mediaId: media.id }
  const View =
    DOWNLOAD_ITEM_VIEWS[useDownloadWay({ target, isDolbyVisionOnly: media.isDolbyVisionOnly })]
  return <View target={target} onChosen={onChosen} />
}
