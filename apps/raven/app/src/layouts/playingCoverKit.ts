import {
  VISUALIZER_COPY,
  type Visualizer,
  nextVisualizerOf,
  visualizerBandHeightOf,
} from '@raven/core'
import { usePlayerPrefs } from '@raven/ui/headless'

import { MUSIC_COPY } from '@/layouts/copy'

// How much of the square a track with no artwork would have had its cover in the equalizer fills.
const SQUARE_SHARE = 0.84

type CoverLabelOfProps = { hasCover: boolean; visualizer: Visualizer }

// What Now Playing's cover says aloud: whether it has artwork, the equalizer's style, and what a press does.
export const coverLabelOf = ({ hasCover, visualizer }: CoverLabelOfProps): string => {
  const style = VISUALIZER_COPY.labels[visualizer]
  return hasCover ? MUSIC_COPY.coverEqualizer(style) : MUSIC_COPY.equalizerAlone(style)
}

type EqualizerBandOfProps = {
  // How wide the cover stands.
  size: number
  hasCover: boolean
}

// How tall the equalizer stands over a cover: its lower half, or most of a coverless square.
export const equalizerBandOf = ({ size, hasCover }: EqualizerBandOfProps): number =>
  hasCover ? visualizerBandHeightOf(size) : Math.round(size * SQUARE_SHARE)

type CoverVisualizerChoice = { visualizer: Visualizer; next: () => void }

/**
 * The equalizer Now Playing's cover draws, which the player's preferences keep and Settings
 * also picks, and the press that moves on to the next of the five.
 */
export const useCoverVisualizer = (): CoverVisualizerChoice => {
  const visualizer = usePlayerPrefs((prefs) => prefs.visualizer)
  const setVisualizer = usePlayerPrefs((prefs) => prefs.setVisualizer)
  return { visualizer, next: () => setVisualizer(nextVisualizerOf(visualizer)) }
}
