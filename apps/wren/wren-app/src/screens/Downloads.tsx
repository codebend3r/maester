import { formatBytes } from '@raven/core'
import { deviceDisk } from '@raven/native'
import { BROWSE_KINDS, keyOfEntry } from '@raven/native/headless'
import { KeyedView, type ViewOf, type ViewsOf, useAudioQueue } from '@raven/ui/headless'
import { useRouter } from 'expo-router'
import type { ComponentProps, ComponentType } from 'react'
import { SectionList, Text, View } from 'react-native'

import { DOWNLOAD_BUTTON_COPY, LIBRARY_PAGE_COPY, WREN_ICONS } from '@raven/wren'
import { DownloadListRow } from '@/components/DownloadListRow'
import { DownloadQueueHead, QueuedSongRow } from '@/components/DownloadQueue'
import { PlayButtons } from '@/components/PlayButtons'
import { downloadQueueOf } from '@/downloads/downloadProgress'
import { useDownloads } from '@/downloads/downloadStore'
import { useStorageMeter } from '@/downloads/storageMeter'
import { CollectionHeader } from '@/screens/library/CollectionHeader'
import {
  type DownloadedRow,
  type DownloadedTarget,
  allTracksOf,
  downloadRowsOf,
} from '@/screens/library/downloadRows'
import { WREN_PAGES, WREN_ROUTES, pageHref } from '@raven/wren-native/headless'
import { usePageInsets } from '@/shell/useShell'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { AlbumArt } from '@/ui/AlbumArt'
import { Card } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { MeterBar } from '@/ui/MeterBar'
import { SectionHeader } from '@/ui/SectionHeader'
import { TextLink } from '@/ui/TextLink'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  ground: { backgroundColor: colors.bg, flex: 1 },
  header: { paddingBottom: SPACE.s2 },
  card: { gap: SPACE.s3, padding: SPACE.s4 },
  cardRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACE.s3,
    justifyContent: 'space-between',
  },
  cardTitle: { ...TYPE.rowStrong, color: colors.text },
  cardValue: { ...TYPE.meta, color: colors.text2 },
  actions: { flexDirection: 'row', gap: SPACE.s3 },
  savedHead: { paddingBottom: SPACE.s2, paddingTop: SPACE.s5 },
  size: { ...TYPE.time, color: colors.text3 },
}))

// What the downloads take of the limit, their quality, and the way to Settings to change them.
function StorageCard() {
  const styles = useStyles()
  const router = useRouter()
  const { value, fraction } = useStorageMeter()
  return (
    <Card style={styles.card}>
      <View style={styles.cardRow}>
        <Text style={styles.cardTitle}>{LIBRARY_PAGE_COPY.onThisDevice}</Text>
        <Text style={styles.cardValue}>{value}</Text>
      </View>
      {fraction !== null && <MeterBar fraction={fraction} />}
      <View style={styles.cardRow}>
        <Text style={styles.cardValue}>{LIBRARY_PAGE_COPY.quality}</Text>
        <TextLink
          label={LIBRARY_PAGE_COPY.manage}
          onPress={() => router.navigate(WREN_ROUTES.settings)}
          isLink
          spoken={LIBRARY_PAGE_COPY.manageLabel}
        />
      </View>
    </Card>
  )
}

type DownloadRowProps = { row: DownloadedRow; onPress: () => void }

// A downloaded album or playlist: the cover saved with it, its name, what it holds and takes.
function DownloadRow({ row, onPress }: DownloadRowProps) {
  const styles = useStyles()
  return (
    <DownloadListRow
      lead={
        <AlbumArt
          cover={row.artworkUri === null ? null : { uri: row.artworkUri, headers: {} }}
          radius={RADIUS.thumb}
          size={SIZE.buttonLarge}
        />
      }
      line={row.line}
      onPress={onPress}
      spoken={row.title}
      title={row.title}
      trailing={<Text style={styles.size}>{formatBytes(row.bytes)}</Text>}
    />
  )
}

function NothingDownloaded() {
  return (
    <EmptyState
      body={LIBRARY_PAGE_COPY.noDownloadsHint}
      icon={WREN_ICONS.downloads}
      title={LIBRARY_PAGE_COPY.noDownloads}
    />
  )
}

// The list's two parts: the songs still to land, and the albums and playlists on the device.
const SECTIONS = { queue: 'queue', saved: 'saved' } as const

type SectionKey = keyof typeof SECTIONS

function SavedHead() {
  const styles = useStyles()
  return (
    <View style={styles.savedHead}>
      <SectionHeader title={DOWNLOAD_BUTTON_COPY.downloaded} />
    </View>
  )
}

type SectionHeadProps = { serverId: string }

const SECTION_HEADS = {
  [SECTIONS.queue]: DownloadQueueHead,
  [SECTIONS.saved]: SavedHead,
} as const satisfies Record<SectionKey, ComponentType<SectionHeadProps>>

type RowViewsProps = {
  [SECTIONS.queue]: ComponentProps<typeof QueuedSongRow>
  [SECTIONS.saved]: DownloadRowProps
}

const ROW_VIEWS = {
  [SECTIONS.queue]: QueuedSongRow,
  [SECTIONS.saved]: DownloadRow,
} as const satisfies ViewsOf<RowViewsProps>

type DownloadsItem = { id: string; view: ViewOf<RowViewsProps> }

type DownloadsSection = { key: SectionKey; data: DownloadsItem[] }

type RenderItemProps = { item: DownloadsItem }

type RenderHeadProps = { section: DownloadsSection }

// The page a downloaded album or playlist opens.
const pageOf = (target: DownloadedTarget): ReturnType<typeof pageHref> => {
  switch (target.kind) {
    case BROWSE_KINDS.album:
      return pageHref({ page: WREN_PAGES.album, id: target.albumId })
    case BROWSE_KINDS.playlist:
      return pageHref({ page: WREN_PAGES.playlist, id: target.playlistId })
    default: {
      const unknown: never = target
      return unknown
    }
  }
}

const renderItem = ({ item }: RenderItemProps) => (
  <KeyedView<RowViewsProps> view={item.view} views={ROW_VIEWS} />
)

type DownloadsListProps = { serverId: string; onBack: () => void }

/**
 * Library's Downloads: what the downloads take, the queue of songs still to land with how far
 * each has come, then the albums and the playlists downloaded from this server, read from the
 * device alone, so the list opens and plays with the server out of reach. A row wears the cover
 * saved with it and opens its page.
 */
export function DownloadsList({ serverId, onBack }: DownloadsListProps) {
  const styles = useStyles()
  const router = useRouter()
  const insets = usePageInsets()
  const entries = useDownloads((state) => state.entries)
  const playlists = useDownloads((state) => state.playlists)
  const playTracks = useAudioQueue((store) => store.playTracks)
  const rows = downloadRowsOf({ entries, playlists, serverId, uriOf: deviceDisk.uriOf })
  const queue = downloadQueueOf({ entries, serverId })
  const tracks = allTracksOf(rows)
  const allSections: DownloadsSection[] = [
    {
      key: SECTIONS.queue,
      data: queue.map((entry) => ({
        id: keyOfEntry(entry),
        view: { key: SECTIONS.queue, props: { entry } },
      })),
    },
    {
      key: SECTIONS.saved,
      data: rows.map((row) => ({
        id: row.key,
        view: {
          key: SECTIONS.saved,
          props: { row, onPress: () => router.push(pageOf(row.target)) },
        },
      })),
    },
  ]
  const sections = allSections.filter(({ data }) => data.length > 0)
  const renderHead = ({ section }: RenderHeadProps) => {
    const Head = SECTION_HEADS[section.key]
    return <Head serverId={serverId} />
  }
  return (
    <SectionList
      ListEmptyComponent={<NothingDownloaded />}
      ListHeaderComponent={
        <CollectionHeader count={null} onBack={onBack} title={LIBRARY_PAGE_COPY.downloads}>
          {sections.length > 0 && <StorageCard />}
          {rows.length > 0 && (
            <View style={styles.actions}>
              <PlayButtons
                onPlay={() => playTracks({ tracks })}
                onShuffle={() => playTracks({ tracks, isShuffled: true })}
              />
            </View>
          )}
        </CollectionHeader>
      }
      ListHeaderComponentStyle={styles.header}
      contentContainerStyle={insets}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      // With nothing on its way the list is one part, which needs no heading.
      renderSectionHeader={queue.length > 0 ? renderHead : undefined}
      sections={sections}
      stickySectionHeadersEnabled={false}
      style={styles.ground}
    />
  )
}
