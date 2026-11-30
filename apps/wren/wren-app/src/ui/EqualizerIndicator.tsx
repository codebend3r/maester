import { useSoundMeter } from '@raven/ui/headless'
import { useEffect, useState } from 'react'
import { AccessibilityInfo, View } from 'react-native'

import { ON_PICTURE } from '@raven/wren'
import { SIZE } from '@/theme/wrenTokens'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'

const BAR_COUNT = 4
const FLOOR = 0.12
const ACCESSIBILITY_EVENTS = { reduceMotionChanged: 'reduceMotionChanged' } as const
const clamp = (value: number): number => Math.min(1, Math.max(0, value))
const bandKey = (index: number): string => `bar-${index}`

const useSpectrum = (isPlaying: boolean): readonly number[] => {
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
    const read = () => setLevels(reader({ count: BAR_COUNT }))
    read()
    const timer = setInterval(read, 50)
    return () => clearInterval(timer)
  }, [isPlaying, reader, isReduced])

  return levels
}

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  bars: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: SIZE.equalizerGap,
    height: SIZE.equalizer,
  },
  bar: {
    backgroundColor: colors.accentText,
    borderRadius: SIZE.equalizerRadius,
    width: SIZE.equalizerBar,
  },
  pictureBar: { backgroundColor: ON_PICTURE.ink },
}))

type EqualizerIndicatorProps = {
  isPlaying: boolean
  isOnPicture?: boolean
}

export function EqualizerIndicator({ isPlaying, isOnPicture = false }: EqualizerIndicatorProps) {
  const styles = useStyles()
  const levels = useSpectrum(isPlaying)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.bars}
    >
      {Array.from({ length: BAR_COUNT }, (_, index) => {
        const share = FLOOR + (1 - FLOOR) * clamp(levels[index] ?? 0)
        return (
          <View
            key={bandKey(index)}
            style={[
              styles.bar,
              isOnPicture && styles.pictureBar,
              { height: share * SIZE.equalizer },
            ]}
          />
        )
      })}
    </View>
  )
}
