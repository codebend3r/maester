import { artistNames } from '@raven/core'
import { keyOfEntry } from '@raven/native/headless'
import {
  DOWNLOAD_BUTTON_COPY,
  DOWNLOAD_QUEUE_COPY,
  KIT_COPY,
  WREN_ICONS,
  factsLineOf,
} from '@raven/wren'
import { WREN_PAGES, pageHref } from '@raven/wren-native/headless'
import { useRouter } from 'expo-router'
import type { ComponentType } from 'react'
import { Text, View } from 'react-native'

import { DownloadListRow } from '@/components/DownloadListRow'
import { DOWNLOAD_STATUSES } from '@/downloads/downloadEntries'
import {
  type QueuedEntry,
  percentOf,
  queueSummaryOf,
  shareOf,
  useDownloadProgress,
} from '@/downloads/downloadProgress'
import { useDownloads } from '@/downloads/downloadStore'
import { type WrenTheme, themedStyles, useWrenTheme, WrenIcon } from '@/theme/wrenTheme'
import { SPACE, TYPE } from '@/theme/wrenTokens'
import { MeterBar } from '@/ui/MeterBar'
import { ProgressRing } from '@/ui/ProgressRing'
import { SectionHeader } from '@/ui/SectionHeader'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  head: { gap: SPACE.s2, paddingBottom: SPACE.s2, paddingTop: SPACE.s4 },
  bytes: { ...TYPE.time, color: colors.text2 },
  state: { ...TYPE.time, color: colors.text2 },
}))

type DownloadQueueHeadProps = { serverId: string }

// How far the downloads on their way have come together: songs landed, bytes in, and a meter.
export function DownloadQueueHead({ serverId }: DownloadQueueHeadProps) {
  const styles = useStyles()
  const entries = useDownloads((state) => state.entries)
  const readings = useDownloadProgress((state) => state.readings)
  const { done, total, reading } = queueSummaryOf({ entries, readings, serverId })
  const isRunning = total > 0
  return (
    <View style={styles.head}>
      <SectionHeader
        title={
          isRunning
            ? DOWNLOAD_BUTTON_COPY.downloading({ done, total })
            : DOWNLOAD_QUEUE_COPY.notDownloaded
        }
      />
      {isRunning && (
        <>
          <MeterBar fraction={shareOf(reading)} />
          <Text style={styles.bytes}>{DOWNLOAD_QUEUE_COPY.bytes(reading)}</Text>
        </>
      )}
    </View>
  )
}

type QueueMarkProps = { share: number }

function WaitingMark() {
  const { colors } = useWrenTheme()
  return <WrenIcon color={colors.text3} name={WREN_ICONS.downloads} />
}

function FailedMark() {
  const { colors } = useWrenTheme()
  return <WrenIcon color={colors.accentText} name={WREN_ICONS.alert} />
}

type QueueLook = { Mark: ComponentType<QueueMarkProps>; stateOf: (share: number) => string }

// How a track still to land is drawn and said, by its status.
const QUEUE_LOOKS = {
  [DOWNLOAD_STATUSES.downloading]: {
    Mark: ProgressRing,
    stateOf: (share: number) => DOWNLOAD_QUEUE_COPY.percent(percentOf(share)),
  },
  [DOWNLOAD_STATUSES.queued]: { Mark: WaitingMark, stateOf: () => DOWNLOAD_QUEUE_COPY.waiting },
  [DOWNLOAD_STATUSES.failed]: { Mark: FailedMark, stateOf: () => DOWNLOAD_QUEUE_COPY.failed },
} as const satisfies Record<QueuedEntry['status'], QueueLook>

type QueuedSongRowProps = { entry: QueuedEntry }

/**
 * A song still to land: a ring filling as its bytes come in, or that it waits or failed. A press
 * opens its album, whose page retries what failed.
 */
export function QueuedSongRow({ entry }: QueuedSongRowProps) {
  const styles = useStyles()
  const router = useRouter()
  const share = useDownloadProgress((state) => shareOf(state.readings[keyOfEntry(entry)]))
  const { track, status } = entry
  const { Mark, stateOf } = QUEUE_LOOKS[status]
  const said = stateOf(share)
  const openAlbum = () => router.push(pageHref({ page: WREN_PAGES.album, id: track.albumId }))
  return (
    <DownloadListRow
      lead={<Mark share={share} />}
      line={factsLineOf([artistNames(track), track.album.title])}
      onPress={openAlbum}
      spoken={KIT_COPY.labelled({ label: track.title, value: said })}
      title={track.title}
      trailing={<Text style={styles.state}>{said}</Text>}
    />
  )
}
