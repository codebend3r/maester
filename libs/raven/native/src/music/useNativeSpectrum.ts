import { swayedLevelsOf } from '@raven/core'
import { type SoundLevels, useSoundMeter } from '@raven/ui/headless'
import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

const ACCESSIBILITY_EVENTS = { reduceMotionChanged: 'reduceMotionChanged' } as const

type UseNativeSpectrumProps = { count: number; isPlaying: boolean }

// How often a native equalizer reads the sound: 20 times a second, which React can keep up with.
export const SPECTRUM_READ_MS = 50

/**
 * What an equalizer reads where no player measures the sound, a TV's, which plays music through
 * its video player: core's stand-in sway, so the drawing still moves while the track plays.
 */
export const SWAYED_LEVELS: SoundLevels = ({ count }) =>
  swayedLevelsOf({ count, timeMs: Date.now() })

/**
 * Whether the system asks for less motion, kept in step with the setting, for a drawing that
 * stands still for it.
 */
export const useIsMotionReduced = (): boolean => {
  const [isReduced, setIsReduced] = useState(false)
  useEffect(() => {
    let isActive = true
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (isActive) setIsReduced(value)
      })
      .catch(() => undefined)
    const subscription = AccessibilityInfo.addEventListener(
      ACCESSIBILITY_EVENTS.reduceMotionChanged,
      setIsReduced,
    )
    return () => {
      isActive = false
      subscription.remove()
    }
  }, [])
  return isReduced
}

/**
 * Reads the shared decoded-audio meter at a UI-safe rate for native equalizers, or the stand-in
 * sway where nothing measures the sound. Paused, or for a viewer who asks for less motion, it
 * holds its last reading.
 */
export const useNativeSpectrum = ({
  count,
  isPlaying,
}: UseNativeSpectrumProps): readonly number[] => {
  const reader = useSoundMeter((meter) => meter.levels) ?? SWAYED_LEVELS
  const isReduced = useIsMotionReduced()
  const [levels, setLevels] = useState<readonly number[]>([])

  useEffect(() => {
    if (!isPlaying || isReduced) return
    const read = () => setLevels(reader({ count }))
    read()
    const timer = setInterval(read, SPECTRUM_READ_MS)
    return () => clearInterval(timer)
  }, [count, isPlaying, isReduced, reader])

  return levels
}
