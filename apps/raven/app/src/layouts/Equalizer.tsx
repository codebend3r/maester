import { useSoundMeter } from '@raven/ui/headless'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { AccessibilityInfo, StyleSheet, View } from 'react-native'
import Svg, { Circle, Rect } from 'react-native-svg'

import { useTheme } from '@/theme/useTheme'

/** The cover visualizers in the handoff, all driven by the same decoded-audio spectrum. */
export const EQUALIZER_VISUALIZERS = {
  rounded: 'rounded',
  mirrored: 'mirrored',
  led: 'led',
  peakHold: 'peakHold',
  dots: 'dots',
  skyline: 'skyline',
} as const

type Visualizer = (typeof EQUALIZER_VISUALIZERS)[keyof typeof EQUALIZER_VISUALIZERS]

type EqualizerProps = {
  width: number
  height: number
  isPlaying: boolean
  variant?: Visualizer
}

const BAR_COUNT = 24
const LED_COUNT = 8
const POLL_MS = 50
const MIN_LEVEL = 0.08
const ACCESSIBILITY_EVENTS = { reduceMotionChanged: 'reduceMotionChanged' } as const
const clamp = (value: number): number => Math.min(1, Math.max(0, value))
const raised = (value: number): number => MIN_LEVEL + (1 - MIN_LEVEL) * clamp(value)
const bandKey = (index: number): string => `band-${index}`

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
    const timer = setInterval(read, POLL_MS)
    return () => clearInterval(timer)
  }, [isPlaying, reader, isReduced])

  return levels
}

type DrawingProps = { levels: readonly number[]; width: number; height: number; color: string }
type Drawing = (props: DrawingProps) => React.JSX.Element

const RoundedBars = ({ levels, width, height, color }: DrawingProps) => {
  const gap = width / (BAR_COUNT * 3)
  const barWidth = (width - gap * (BAR_COUNT - 1)) / BAR_COUNT
  return (
    <Svg height={height} width={width}>
      {levels.map((level, index) => {
        const barHeight = height * raised(level)
        return (
          <Rect
            fill={color}
            height={barHeight}
            key={bandKey(index)}
            rx={barWidth / 2}
            width={barWidth}
            x={index * (barWidth + gap)}
            y={height - barHeight}
          />
        )
      })}
    </Svg>
  )
}

const MirroredBars = ({ levels, width, height, color }: DrawingProps) => {
  const gap = width / (BAR_COUNT * 3)
  const barWidth = (width - gap * (BAR_COUNT - 1)) / BAR_COUNT
  return (
    <Svg height={height} width={width}>
      {levels.map((level, index) => {
        const barHeight = (height / 2) * raised(level)
        const x = index * (barWidth + gap)
        return (
          <Fragment key={bandKey(index)}>
            <Rect
              fill={color}
              height={barHeight}
              rx={barWidth / 2}
              width={barWidth}
              x={x}
              y={height / 2 - barHeight}
            />
            <Rect
              fill={color}
              height={barHeight}
              rx={barWidth / 2}
              width={barWidth}
              x={x}
              y={height / 2}
            />
          </Fragment>
        )
      })}
    </Svg>
  )
}

const LedSegments = ({ levels, width, height, color }: DrawingProps) => {
  const gap = width / (BAR_COUNT * 3)
  const barWidth = (width - gap * (BAR_COUNT - 1)) / BAR_COUNT
  const segmentGap = height / 40
  const segmentHeight = (height - segmentGap * (LED_COUNT - 1)) / LED_COUNT
  return (
    <Svg height={height} width={width}>
      {levels.flatMap((level, index) =>
        Array.from({ length: LED_COUNT }, (_, segment) => (
          <Rect
            fill={segment / LED_COUNT <= level ? color : `${color}44`}
            height={segmentHeight}
            key={`${bandKey(index)}-${segment}`}
            rx={barWidth / 3}
            width={barWidth}
            x={index * (barWidth + gap)}
            y={height - segmentHeight - segment * (segmentHeight + segmentGap)}
          />
        )),
      )}
    </Svg>
  )
}

const PeakHold = ({ levels, width, height, color }: DrawingProps) => {
  const peaks = useMemo(() => levels.map(raised), [levels])
  return (
    <Svg height={height} width={width}>
      {peaks.map((level, index) => {
        const x = (index / BAR_COUNT) * width
        const barWidth = width / BAR_COUNT - 2
        const barHeight = height * level
        return (
          <Fragment key={bandKey(index)}>
            <Rect
              fill={color}
              height={barHeight}
              rx={barWidth / 2}
              width={barWidth}
              x={x}
              y={height - barHeight}
            />
            <Rect fill={color} height={2} width={barWidth} x={x} y={height - barHeight} />
          </Fragment>
        )
      })}
    </Svg>
  )
}

const DotWave = ({ levels, width, height, color }: DrawingProps) => {
  const rows = 5
  const columns = BAR_COUNT
  return (
    <Svg height={height} width={width}>
      {Array.from({ length: columns * rows }, (_, position) => {
        const column = position % columns
        const row = Math.floor(position / columns)
        const isActive = raised(levels[column] ?? 0) > (row + 1) / rows
        return (
          <Circle
            cx={(column + 0.5) * (width / columns)}
            cy={(row + 0.5) * (height / rows)}
            fill={isActive ? color : `${color}44`}
            key={`dot-${position}`}
            r={Math.min(width / columns, height / rows) * 0.24}
          />
        )
      })}
    </Svg>
  )
}

const Skyline = ({ levels, width, height, color }: DrawingProps) => (
  <Svg height={height} width={width}>
    {levels.map((level, index) => {
      const barHeight = height * raised(level)
      return (
        <Rect
          fill={color}
          height={barHeight}
          key={bandKey(index)}
          width={width / BAR_COUNT + 1}
          x={(index / BAR_COUNT) * width}
          y={height - barHeight}
        />
      )
    })}
  </Svg>
)

const DRAWINGS = {
  [EQUALIZER_VISUALIZERS.rounded]: RoundedBars,
  [EQUALIZER_VISUALIZERS.mirrored]: MirroredBars,
  [EQUALIZER_VISUALIZERS.led]: LedSegments,
  [EQUALIZER_VISUALIZERS.peakHold]: PeakHold,
  [EQUALIZER_VISUALIZERS.dots]: DotWave,
  [EQUALIZER_VISUALIZERS.skyline]: Skyline,
} as const satisfies Record<Visualizer, Drawing>

export const Equalizer = ({
  width,
  height,
  isPlaying,
  variant = EQUALIZER_VISUALIZERS.skyline,
}: EqualizerProps) => {
  const played = useTheme((theme) => theme.palette.played)
  const levels = useSpectrum(isPlaying)
  const Drawing = DRAWINGS[variant]
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.cover, { width, height }]}
    >
      <View style={styles.drawing}>
        <Drawing color={played} height={height} levels={levels} width={width} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  cover: { overflow: 'hidden' },
  drawing: { position: 'absolute', bottom: 0, left: 0 },
})
