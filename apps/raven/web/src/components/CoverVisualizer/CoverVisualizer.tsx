import type { Visualizer } from '@raven/core'
import { SoundVisualizer, type VisualizerClasses, classNames } from '@raven/ui'
import styles from '@/components/CoverVisualizer/CoverVisualizer.module.scss'

const CLASSES = {
  accent: styles.accent,
  light: styles.light,
  lampLow: styles.lampLow,
  lampMid: styles.lampMid,
  lampHigh: styles.lampHigh,
  skylineFoot: styles.skylineFoot,
  skylineTop: styles.skylineTop,
  fade: styles.fade,
  veil: styles.veil,
  plate: styles.plate,
} as const satisfies VisualizerClasses

type CoverVisualizerProps = {
  visualizer: Visualizer
  // Whether the track plays: the shapes follow the sound while it does and hold while it is paused.
  isPlaying: boolean
  // The area of the cover's grid it shares with the picture.
  className?: string
}

/**
 * The equalizer over the lower half of a cover, in one of core's visualizers with the shade that
 * one stands on, painted from raven's tokens. The cover lays it over its picture. Decorative.
 */
export const CoverVisualizer = ({ visualizer, isPlaying, className }: CoverVisualizerProps) => (
  <SoundVisualizer
    visualizer={visualizer}
    isPlaying={isPlaying}
    classes={CLASSES}
    className={classNames([styles.band, className])}
  />
)
