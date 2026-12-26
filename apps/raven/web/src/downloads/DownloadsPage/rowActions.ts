import {
  DESKTOP_REQUESTS,
  DOWNLOAD_STATUS_KINDS,
  type DownloadStatus,
  type DownloadView,
} from '@raven/core'
import type { IconName } from '@raven/ui'
import { useChangeDownloads } from '@/downloads/downloadsApi'
import { DOWNLOAD_ROW_COPY } from '@/downloads/DownloadsPage/copy'
import { usePlayDownload } from '@/downloads/DownloadsPage/usePlayDownload'
import { COMMON_COPY } from '@/lib/copy'
import { handled } from '@/lib/handled'

// The one action a row's status allows beside Delete.
export const ROW_ACTIONS = {
  play: 'play',
  pause: 'pause',
  resume: 'resume',
  retry: 'retry',
} as const

export type RowAction = (typeof ROW_ACTIONS)[keyof typeof ROW_ACTIONS]

// Each action's button: its words and its icon.
export const ACTION_BUTTONS = {
  [ROW_ACTIONS.play]: { label: COMMON_COPY.play, icon: 'play' },
  [ROW_ACTIONS.pause]: { label: COMMON_COPY.pause, icon: 'pause' },
  [ROW_ACTIONS.resume]: { label: DOWNLOAD_ROW_COPY.resume, icon: 'download' },
  [ROW_ACTIONS.retry]: { label: DOWNLOAD_ROW_COPY.retry, icon: 'rescan' },
} as const satisfies Record<RowAction, { label: string; icon: IconName }>

// The action each status allows: Play once ready, Pause while it waits or runs, then Resume or Retry.
const STATUS_ACTIONS = {
  [DOWNLOAD_STATUS_KINDS.ready]: ROW_ACTIONS.play,
  [DOWNLOAD_STATUS_KINDS.queued]: ROW_ACTIONS.pause,
  [DOWNLOAD_STATUS_KINDS.downloading]: ROW_ACTIONS.pause,
  [DOWNLOAD_STATUS_KINDS.paused]: ROW_ACTIONS.resume,
  [DOWNLOAD_STATUS_KINDS.failed]: ROW_ACTIONS.retry,
} as const satisfies Record<DownloadStatus['kind'], RowAction>

const actionOf = (status: DownloadStatus): RowAction => STATUS_ACTIONS[status.kind]

// The request each action but Play sends main.
const ACTION_REQUESTS = {
  [ROW_ACTIONS.pause]: DESKTOP_REQUESTS.pauseDownload,
  [ROW_ACTIONS.resume]: DESKTOP_REQUESTS.resumeDownload,
  [ROW_ACTIONS.retry]: DESKTOP_REQUESTS.retryDownload,
} as const satisfies Record<Exclude<RowAction, typeof ROW_ACTIONS.play>, string>

// What Play does on a ready row: opens a video in the player, or queues a track with its group.
export const ROW_PLAYS = { player: 'player', queue: 'queue', none: 'none' } as const

/**
 * `none` is a ready track of a server Raven no longer holds, which the music engine has nothing
 * to queue it by, so its row shows no Play.
 */
export type RowPlay =
  | { kind: typeof ROW_PLAYS.player }
  | { kind: typeof ROW_PLAYS.queue; play: () => void }
  | { kind: typeof ROW_PLAYS.none }

type UseRowActionProps = {
  view: DownloadView
  // What Play does once the row is ready.
  play: RowPlay
}

/**
 * The one action a download's status allows, whether it can be taken now (a ready track of a
 * server Raven no longer holds has none), and the press that takes it.
 */
export const useRowAction = ({ view, play }: UseRowActionProps) => {
  const change = useChangeDownloads()
  const playDownload = usePlayDownload()
  const { downloadId } = view
  const action = actionOf(view.status)

  // A track plays in the music engine, which finds its file, so it needs no grant and no server.
  const playRow = async (): Promise<unknown> => {
    switch (play.kind) {
      case ROW_PLAYS.player:
        return playDownload(downloadId)
      case ROW_PLAYS.queue:
        return play.play()
      case ROW_PLAYS.none:
        return undefined
      default: {
        const unreachable: never = play
        return unreachable
      }
    }
  }

  const act = async (): Promise<unknown> =>
    action === ROW_ACTIONS.play ? playRow() : change({ type: ACTION_REQUESTS[action], downloadId })

  return {
    action,
    hasAction: action !== ROW_ACTIONS.play || play.kind !== ROW_PLAYS.none,
    act: () => handled(act()),
  }
}
