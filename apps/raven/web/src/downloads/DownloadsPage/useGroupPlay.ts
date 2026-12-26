import { type DownloadView, isMusicGroup } from '@raven/core'
import { useAudioQueue } from '@raven/ui/headless'
import type { Grouped } from '@/downloads/DownloadsPage/groups'
import { type MusicQueue, musicQueueOf } from '@/downloads/DownloadsPage/musicQueue'
import { ROW_PLAYS, type RowPlay } from '@/downloads/DownloadsPage/rowActions'

type PlayFromProps = { queue: MusicQueue; startAt: number }

const PLAYS_IN_PLAYER = { kind: ROW_PLAYS.player } as const satisfies RowPlay
const PLAYS_NOTHING = { kind: ROW_PLAYS.none } as const satisfies RowPlay

export type GroupPlay = {
  // What Play does on one of the group's downloads.
  playOf: (view: DownloadView) => RowPlay
  // Plays an album's or a playlist's downloaded tracks from the first; null for any other group.
  playAll: (() => void) | null
}

// How a group's downloads play: a video opens in the player, and a track queues its group's from it.
export const useGroupPlay = (grouped: Grouped): GroupPlay => {
  const playTracks = useAudioQueue((store) => store.playTracks)
  const queue = musicQueueOf(grouped)
  const playFrom = ({ queue: { source, playable }, startAt }: PlayFromProps) =>
    playTracks({ tracks: playable.map(({ track }) => track), startAt, source })
  return {
    playOf: ({ downloadId }) => {
      if (!isMusicGroup(grouped.group)) return PLAYS_IN_PLAYER
      const startAt = queue?.playable.findIndex((each) => each.downloadId === downloadId) ?? -1
      if (queue === null || startAt < 0) return PLAYS_NOTHING
      return { kind: ROW_PLAYS.queue, play: () => playFrom({ queue, startAt }) }
    },
    playAll: queue === null ? null : () => playFrom({ queue, startAt: 0 }),
  }
}
