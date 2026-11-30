import { useSoundMeter } from '@raven/ui/headless'
import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

const ACCESSIBILITY_EVENTS = { reduceMotionChanged: 'reduceMotionChanged' } as const

type UseNativeSpectrumProps = { count: number; isPlaying: boolean }

/** Reads the shared decoded-audio meter at a UI-safe rate for native visualizers. */
export const useNativeSpectrum = ({
  count,
  isPlaying,
}: UseNativeSpectrumProps): readonly number[] => {
  const reader = useSoundMeter((meter) => meter.levels)
  const [isReduced, setIsReduced] = useState(false)
  const [levels, setLevels] = useState<readonly number[]>([])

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

  useEffect(() => {
    if (!isPlaying || isReduced || reader === null) return
    const read = () => setLevels(reader({ count }))
    read()
    const timer = setInterval(read, 50)
    return () => clearInterval(timer)
  }, [count, isPlaying, isReduced, reader])

  return levels
}
