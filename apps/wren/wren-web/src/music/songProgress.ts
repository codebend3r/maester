import { watchPageHide } from '@raven/ui'
import { deviceSpotFor, useKeepSongProgress as useKeepDeviceSongProgress } from '@raven/wren-data'
import { wrenClient } from '@/lib/wrenClient'

/**
 * Keeps each song's progress in this browser as the queue plays it, as the apps keep theirs, and
 * as the page goes too (a closed tab, a reload, Wren for Mac quitting). The shell mounts it beside
 * the audio host, so whatever plays is kept.
 */
export const useKeepSongProgress = (): void =>
  useKeepDeviceSongProgress({ serverId: wrenClient.serverId, watchLeave: watchPageHide })

// Where this browser left a song, read as it starts, for the audio host to start it at.
export const deviceSpotOf = deviceSpotFor(wrenClient)
