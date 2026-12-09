import { SoundVisualizer, type VisualizerClasses } from '@raven/ui'
import { classNames, isPlayingOf, useAudioQueue, usePlayerPrefs } from '@raven/ui/headless'
import { useState } from 'react'
import type { Playing } from '@/screens/NowPlaying/usePlaying'
import { RADII } from '@/theme/tokens'
import { AlbumArt } from '@/ui/AlbumArt/AlbumArt'
import { TrackCoverMenu } from '@/ui/CoverMenu/CoverMenu'
import styles from '@/screens/NowPlaying/PlayerCover.module.scss'

// What the equalizer's shapes and the shade behind them are painted with, from Wren's own tokens.
const PAINTS = {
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

type PlayerCoverProps = Pick<Playing, 'cover' | 'track'> & {
  // The layout's own class, which sizes the cover to its column.
  className: string
}

/**
 * The playing song's cover, large and raised, in the middle of its column, with the equalizer
 * picked in Settings over its lower half: it follows the sound while the queue plays and holds
 * while it is paused. Held, the cover opens the song's cover menu: what it is, Go to album and
 * Go to artist.
 */
export function PlayerCover({ cover, track, className }: PlayerCoverProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const visualizer = usePlayerPrefs((prefs) => prefs.visualizer)
  const isPlaying = useAudioQueue(isPlayingOf)
  return (
    <span className={classNames([styles.cover, className])}>
      <AlbumArt cover={cover} isRaised onHold={() => setIsMenuOpen(true)} radius={RADII.art} />
      <SoundVisualizer
        className={styles.equalizer}
        classes={PAINTS}
        isPlaying={isPlaying}
        visualizer={visualizer}
      />
      {isMenuOpen && <TrackCoverMenu onClose={() => setIsMenuOpen(false)} track={track} />}
    </span>
  )
}
