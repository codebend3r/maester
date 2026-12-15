import type { MediaTracks, SubtitleTrack } from '@raven/core'

// The file's tracks, which of them play, and the ways to change that.
export type TrackSelection = {
  tracks: MediaTracks | null
  tracksFailed: boolean
  tracksPending: boolean
  // The `0:a:N` track to play, or null for the file's default.
  audio: number | null
  // Whether the audio playing is the file's own default, which direct play gets without help.
  isDefaultAudio: boolean
  subtitle: SubtitleTrack | null
  /**
   * A remembered audio language may mean a converted stream; while the track
   * list is on its way, no source should start only to be swapped.
   */
  isWaitingForTracks: boolean
  // The engine switches tracks itself, so the menu shows the pick even when nothing is converted.
  shouldPlayPickedAudio: boolean
  pickAudio: (index: number | null) => void
  pickSubtitle: (id: string | null) => void
}
