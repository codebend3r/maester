import type { Track } from '@raven/core'
import { useRouter } from 'expo-router'
import { type ReactNode, useState } from 'react'

import { DOWNLOAD_BUTTON_COPY, LIBRARY_SEGMENTS, WREN_ICONS } from '@raven/wren'
import { DetailAction } from '@/components/DetailAction'
import type { DownloadCollection } from '@/downloads/downloadEntries'
import { DOWNLOAD_PROGRESS } from '@/downloads/downloadViews'
import { useCollectionDownload } from '@/downloads/useCollectionDownload'
import type { Cover } from '@raven/wren-native'
import { libraryHref } from '@raven/wren-native/headless'
import { ProgressRing } from '@/ui/ProgressRing'
import { SheetActions } from '@/ui/SheetActions'
import { useWrenTheme, WrenIcon } from '@/theme/wrenTheme'
import { SIZE } from '@/theme/wrenTokens'
import { BottomSheet } from '@/ui/BottomSheet'

// What the button shows and does in one state of its download.
type DownloadAction = {
  label: string
  spoken: string
  glyph: ReactNode
  onPress: () => void
}

type DownloadButtonProps = {
  serverId: string
  tracks: readonly Track[]
  collection: DownloadCollection
  // The album's or playlist's name and cover, at the top of the Remove download sheet.
  title: string
  cover: Cover | null
}

/**
 * An album's or a playlist's download: Download, then a ring filling as its bytes arrive, which
 * opens the queue on Library's Downloads, then Downloaded in red, which offers Remove download,
 * or Retry when one failed.
 */
export function DownloadButton({
  serverId,
  tracks,
  collection,
  title,
  cover,
}: DownloadButtonProps) {
  const { colors } = useWrenTheme()
  const router = useRouter()
  const { progress, share, download, remove } = useCollectionDownload({
    serverId,
    tracks,
    collection,
  })
  const [isRemoving, setIsRemoving] = useState(false)
  const removeDownload = () => {
    setIsRemoving(false)
    remove()
  }
  const actions = {
    [DOWNLOAD_PROGRESS.none]: {
      label: DOWNLOAD_BUTTON_COPY.download,
      spoken: DOWNLOAD_BUTTON_COPY.download,
      glyph: <WrenIcon color={colors.text2} name={WREN_ICONS.download} />,
      onPress: download,
    },
    // On its way, it opens the queue, which says how far each song has come.
    [DOWNLOAD_PROGRESS.downloading]: {
      label: DOWNLOAD_BUTTON_COPY.progress(progress),
      spoken: DOWNLOAD_BUTTON_COPY.downloading(progress),
      glyph: <ProgressRing share={share} />,
      onPress: () => router.push(libraryHref(LIBRARY_SEGMENTS.downloads)),
    },
    [DOWNLOAD_PROGRESS.done]: {
      label: DOWNLOAD_BUTTON_COPY.downloaded,
      spoken: DOWNLOAD_BUTTON_COPY.downloaded,
      glyph: <WrenIcon color={colors.accentText} name={WREN_ICONS.downloaded} size={SIZE.icon} />,
      onPress: () => setIsRemoving(true),
    },
    [DOWNLOAD_PROGRESS.failed]: {
      label: DOWNLOAD_BUTTON_COPY.retryShort,
      spoken: DOWNLOAD_BUTTON_COPY.retry,
      glyph: <WrenIcon color={colors.accentText} name={WREN_ICONS.alert} />,
      onPress: download,
    },
  } as const satisfies Record<typeof progress.kind, DownloadAction>
  const { label, spoken, glyph, onPress } = actions[progress.kind]
  return (
    <>
      <DetailAction glyph={glyph} label={label} onPress={onPress} spoken={spoken} />
      <BottomSheet
        head={{ title, subtitle: DOWNLOAD_BUTTON_COPY.downloaded, cover }}
        isOpen={isRemoving}
        onClose={() => setIsRemoving(false)}
      >
        <SheetActions
          groups={[
            [
              {
                icon: WREN_ICONS.trash,
                label: DOWNLOAD_BUTTON_COPY.remove,
                onPress: removeDownload,
              },
            ],
          ]}
        />
      </BottomSheet>
    </>
  )
}
