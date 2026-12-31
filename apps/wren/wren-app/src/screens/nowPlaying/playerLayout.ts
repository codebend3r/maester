import type { Pane, SongActions } from '@raven/wren'

import type { Playing } from '@/screens/nowPlaying/usePlaying'

/**
 * What Now Playing hands each of its layouts. The pane shown and the cover's menu are the sheet's
 * own, since a tablet changes layout as it turns and would lose what a layout kept.
 */
export type PlayerLayoutProps = {
  playing: Playing
  actions: SongActions
  // Opens the song's cover menu.
  onCoverMenu: () => void
  pane: Pane
  onPane: (pane: Pane) => void
}
