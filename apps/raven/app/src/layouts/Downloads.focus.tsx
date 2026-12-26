import { DOWNLOAD_COPY } from '@/downloads/copy'
import type { DownloadsKit, DownloadsLayoutProps } from '@/layouts/downloadsKit'
import { focusItem } from '@/layouts/ItemLayout.focus'
import { CAN_DOWNLOAD } from '@/layouts/downloadKind'

// A TV's Downloads, which no menu leads to: a line saying the TVs keep nothing on the device.
const DownloadsLayout = ({ onBack }: DownloadsLayoutProps) => (
  <focusItem.ItemNotice notice={DOWNLOAD_COPY.notHere} onBack={onBack} />
)

// No library lists a Downloads page on a TV, so its cards are never asked for.
const LibraryDownloadsList = () => null

export const focusDownloads: DownloadsKit = {
  DownloadsLayout,
  LibraryDownloadsList,
  canDownload: CAN_DOWNLOAD.focus,
}
