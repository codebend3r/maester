import { IGNORED } from '@raven/native/headless'
import { useAudioQueue } from '@raven/ui/headless'
import { useRouter } from 'expo-router'

import { confirmDelete } from '@/downloads/confirmDelete'
import { DOWNLOAD_KINDS } from '@/downloads/downloadEntries'
import { FINISHED_KINDS } from '@/downloads/downloadsPage'
import type { DownloadHandlers, ShownGroup } from '@/layouts/downloadsKit'
import { ROUTE_TARGETS, hrefOf } from '@/routes'
import { useDownloads } from '@/stores/downloads'

// A finished group the music queue plays.
type MusicGroup = Extract<ShownGroup, { kind: typeof FINISHED_KINDS.music }>

type PlayMusicProps = { group: MusicGroup; startAt: number }

/**
 * What a page of downloads does with each: a video plays in the player and a track in the music
 * queue, from the files on the device; a delete asks first.
 */
export const useDownloadHandlers = (): DownloadHandlers => {
  const router = useRouter()
  const playTracks = useAudioQueue((store) => store.playTracks)
  const store = useDownloads.getState
  const playVideo = (mediaId: number) =>
    router.push(hrefOf({ kind: ROUTE_TARGETS.play, mediaId, at: 0 }))
  const playMusic = ({ group, startAt }: PlayMusicProps) =>
    playTracks({
      tracks: group.tracks,
      startAt,
      source: group.source,
    })
  return {
    onCancel: ({ key }) => {
      store().cancel({ key }).catch(IGNORED)
    },
    onRetry: ({ key }) => {
      store().retry({ key }).catch(IGNORED)
    },
    onDelete: (row) =>
      confirmDelete({
        name: row.title,
        onDelete: () => {
          store().remove({ key: row.key }).catch(IGNORED)
        },
      }),
    onDeleteGroup: (group) =>
      confirmDelete({
        name: group.title,
        onDelete: () => {
          store().removeGroup({ groupKey: group.key }).catch(IGNORED)
        },
      }),
    onPlay: ({ group, row }) => {
      if (row.kind === DOWNLOAD_KINDS.video) return playVideo(row.mediaId)
      if (group.kind !== FINISHED_KINDS.music) return
      playMusic({
        group,
        startAt: Math.max(
          0,
          group.tracks.findIndex(({ id }) => id === row.mediaId),
        ),
      })
    },
    onPlayGroup: (group) => {
      if (group.kind === FINISHED_KINDS.music) return playMusic({ group, startAt: 0 })
      const [first] = group.rows
      if (first !== undefined) playVideo(first.mediaId)
    },
  }
}
