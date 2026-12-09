import {
  type Visualizer,
  VISUALIZER_BANDS,
  VISUALIZER_INKS,
  VISUALIZER_OPACITIES,
  VISUALIZER_SHADES,
  VISUALIZER_SHADE_OF,
  VISUALIZER_TONES,
  type VisualizerShade,
  type VisualizerShape,
  type VisualizerTone,
  heldPeaksOf,
  restShapesOf,
  visualizerShapesOf,
} from '@raven/core'
import { useSoundMeter } from '@raven/ui/headless'
import { type ComponentType, useEffect, useId, useState } from 'react'
import { View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { SPECTRUM_READ_MS, SWAYED_LEVELS, useIsMotionReduced } from '@/music/useNativeSpectrum'

type UseVisualizerShapesProps = { visualizer: Visualizer; isPlaying: boolean }

// What one visualizer drew last: its shapes, and the peaks Peak hold remembers between readings.
type Drawn = {
  visualizer: Visualizer
  shapes: VisualizerShape[]
  peaks: number[]
  at: number
}

/**
 * A visualizer's shapes for the live sound, read 20 times a second while the track plays. Paused
 * they hold where they are; for a viewer who asks for less motion they stand at their rest.
 */
const useVisualizerShapes = ({ visualizer, isPlaying }: UseVisualizerShapesProps) => {
  const reader = useSoundMeter((meter) => meter.levels) ?? SWAYED_LEVELS
  const isReduced = useIsMotionReduced()
  const [drawn, setDrawn] = useState<Drawn | null>(null)

  useEffect(() => {
    if (!isPlaying || isReduced) return
    const count = VISUALIZER_BANDS[visualizer]
    const read = () =>
      setDrawn((last) => {
        const now = Date.now()
        // Another visualizer's peaks are not this one's.
        const kept = last?.visualizer === visualizer ? last : null
        const levels = reader({ count })
        const peaks = heldPeaksOf({
          peaks: kept?.peaks ?? [],
          levels,
          elapsedMs: now - (kept?.at ?? now),
        })
        return {
          visualizer,
          shapes: visualizerShapesOf({ visualizer, levels, peaks }),
          peaks,
          at: now,
        }
      })
    read()
    const timer = setInterval(read, SPECTRUM_READ_MS)
    return () => clearInterval(timer)
  }, [visualizer, isPlaying, isReduced, reader])

  return drawn?.visualizer === visualizer && !isReduced ? drawn.shapes : restShapesOf(visualizer)
}

type ShadeProps = { id: string }

// A fade up from the foot of the band, clear at its top.
const FadeShade = ({ id }: ShadeProps) => (
  <>
    <Defs>
      <LinearGradient id={id} x1="0" x2="0" y1="1" y2="0">
        <Stop
          offset="0"
          stopColor={VISUALIZER_INKS.shade}
          stopOpacity={VISUALIZER_OPACITIES.fadeFoot}
        />
        <Stop offset="1" stopColor={VISUALIZER_INKS.shade} stopOpacity={0} />
      </LinearGradient>
    </Defs>
    <Rect fill={`url(#${id})`} height="100%" width="100%" />
  </>
)

const VeilShade = () => (
  <Rect
    fill={VISUALIZER_INKS.shade}
    height="100%"
    opacity={VISUALIZER_OPACITIES.veil}
    width="100%"
  />
)

const PlateShade = () => <Rect fill={VISUALIZER_INKS.plate} height="100%" width="100%" />

const NoShade = () => null

const SHADES = {
  [VISUALIZER_SHADES.fade]: FadeShade,
  [VISUALIZER_SHADES.veil]: VeilShade,
  [VISUALIZER_SHADES.plate]: PlateShade,
  [VISUALIZER_SHADES.none]: NoShade,
} as const satisfies Record<VisualizerShade, ComponentType<ShadeProps>>

// The id a test finds a cover's equalizer by, naming the visualizer it draws.
export const visualizerTestIdOf = (visualizer: Visualizer): string => `visualizer-${visualizer}`

type CoverVisualizerProps = {
  visualizer: Visualizer
  // The band's size on the screen: the cover's width, and the share of its height the app gives.
  width: number
  height: number
  isPlaying: boolean
  // The app's own playing colour, which the rounded bars and Peak hold wear.
  accent: string
}

/**
 * A cover's equalizer on a phone, a tablet or a TV: one of core's five visualizers over its
 * shade, following the live sound where the player measures it (`@raven/audio`'s decoded
 * spectrum) and a stand-in sway where none does (a TV's video player). It takes no touch and
 * says nothing aloud; the cover under it does.
 */
export const CoverVisualizer = ({
  visualizer,
  width,
  height,
  isPlaying,
  accent,
}: CoverVisualizerProps) => {
  const shapes = useVisualizerShapes({ visualizer, isPlaying })
  const shadeId = useId()
  const skylineId = useId()
  const Shade = SHADES[VISUALIZER_SHADE_OF[visualizer]]
  const fills = {
    [VISUALIZER_TONES.accent]: accent,
    [VISUALIZER_TONES.light]: VISUALIZER_INKS.light,
    [VISUALIZER_TONES.lampLow]: VISUALIZER_INKS.lampLow,
    [VISUALIZER_TONES.lampMid]: VISUALIZER_INKS.lampMid,
    [VISUALIZER_TONES.lampHigh]: VISUALIZER_INKS.lampHigh,
    [VISUALIZER_TONES.skyline]: `url(#${skylineId})`,
  } as const satisfies Record<VisualizerTone, string>
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      testID={visualizerTestIdOf(visualizer)}
    >
      <Svg height={height} width={width}>
        <Defs>
          {/* The skyline's body, from the band's foot to its top, whatever each column's height. */}
          <LinearGradient
            gradientUnits="userSpaceOnUse"
            id={skylineId}
            x1={0}
            x2={0}
            y1={height}
            y2={0}
          >
            <Stop
              offset="0"
              stopColor={VISUALIZER_INKS.skylineFoot}
              stopOpacity={VISUALIZER_OPACITIES.skylineFoot}
            />
            <Stop
              offset="1"
              stopColor={VISUALIZER_INKS.skylineTop}
              stopOpacity={VISUALIZER_OPACITIES.skylineTop}
            />
          </LinearGradient>
        </Defs>
        <Shade id={shadeId} />
        {shapes.map((shape, index) => (
          <Rect
            fill={fills[shape.tone]}
            height={shape.height * height}
            // A shape's place in the list is its own: the list never reorders.
            key={`${visualizer}-${index}`}
            opacity={shape.opacity}
            rx={shape.radius * shape.width * width}
            width={shape.width * width}
            x={shape.x * width}
            y={shape.y * height}
          />
        ))}
      </Svg>
    </View>
  )
}
