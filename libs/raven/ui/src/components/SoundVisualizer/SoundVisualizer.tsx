import {
  type Visualizer,
  VISUALIZER_BAND,
  VISUALIZER_SHADES,
  VISUALIZER_SHADE_OF,
  VISUALIZER_TONES,
  type VisualizerShade,
  type VisualizerTone,
  restShapesOf,
} from '@raven/core'
import { useId, useMemo, useRef } from 'react'
import { classNames } from '@/lib/classNames'
import { useSoundVisualizer } from '@/lib/useSoundVisualizer'

// The attribute every cover equalizer carries, naming its visualizer, so a test finds one no screen reader is told of.
export const VISUALIZER_MARK = 'data-visualizer'

/**
 * What an app's stylesheet paints: a class a tone for the shapes' `fill`, one for each end of the
 * skyline's fade (`stop-color` and `stop-opacity`), and one for each shade behind the shapes
 * (the band's own `background`).
 */
const VISUALIZER_PAINTS = {
  accent: 'accent',
  light: 'light',
  lampLow: 'lampLow',
  lampMid: 'lampMid',
  lampHigh: 'lampHigh',
  skylineFoot: 'skylineFoot',
  skylineTop: 'skylineTop',
  fade: 'fade',
  veil: 'veil',
  plate: 'plate',
} as const

type VisualizerPaint = (typeof VISUALIZER_PAINTS)[keyof typeof VISUALIZER_PAINTS]

export type VisualizerClasses = Record<VisualizerPaint, string | undefined>

// The class a shape of each tone wears; the skyline's body is filled by the fade instead.
const TONE_PAINTS = {
  [VISUALIZER_TONES.accent]: VISUALIZER_PAINTS.accent,
  [VISUALIZER_TONES.light]: VISUALIZER_PAINTS.light,
  [VISUALIZER_TONES.lampLow]: VISUALIZER_PAINTS.lampLow,
  [VISUALIZER_TONES.lampMid]: VISUALIZER_PAINTS.lampMid,
  [VISUALIZER_TONES.lampHigh]: VISUALIZER_PAINTS.lampHigh,
  [VISUALIZER_TONES.skyline]: null,
} as const satisfies Record<VisualizerTone, VisualizerPaint | null>

// The class the band wears for the shade its visualizer stands on; the skyline stands on none.
const SHADE_PAINTS = {
  [VISUALIZER_SHADES.fade]: VISUALIZER_PAINTS.fade,
  [VISUALIZER_SHADES.veil]: VISUALIZER_PAINTS.veil,
  [VISUALIZER_SHADES.plate]: VISUALIZER_PAINTS.plate,
  [VISUALIZER_SHADES.none]: null,
} as const satisfies Record<VisualizerShade, VisualizerPaint | null>

type SoundVisualizerProps = {
  visualizer: Visualizer
  // Whether the track plays: the shapes follow the sound while it does and hold while it is paused.
  isPlaying: boolean
  // The app's own classes for the colours, since each app wears its own tokens.
  classes: VisualizerClasses
  className?: string
}

/**
 * A cover's equalizer: one of core's visualizers as an SVG that fills whatever band the app
 * lays it in, on the shade that visualizer stands on, its shapes following the live sound
 * (`useSoundVisualizer`). It carries no styles of its own; the app paints it through `classes`.
 * Decorative.
 */
export const SoundVisualizer = ({
  visualizer,
  isPlaying,
  classes,
  className,
}: SoundVisualizerProps) => {
  const ref = useRef<SVGGElement>(null)
  const fade = useId()
  const shapes = useMemo(() => restShapesOf(visualizer), [visualizer])
  useSoundVisualizer({ ref, visualizer, isPlaying })
  const shade = SHADE_PAINTS[VISUALIZER_SHADE_OF[visualizer]]
  const mark = { [VISUALIZER_MARK]: visualizer }
  return (
    <svg
      {...mark}
      aria-hidden="true"
      className={classNames([className, shade !== null && classes[shade]])}
      preserveAspectRatio="none"
      viewBox="0 0 1 1"
    >
      <defs>
        {/* The skyline's body, from its foot to the band's top, whatever each column's height. */}
        <linearGradient gradientUnits="userSpaceOnUse" id={fade} x1="0" x2="0" y1="1" y2="0">
          <stop className={classes.skylineFoot} offset="0" />
          <stop className={classes.skylineTop} offset="1" />
        </linearGradient>
      </defs>
      {/* Keyed by the visualizer, so a change of style draws its own shapes afresh. */}
      <g key={visualizer} ref={ref}>
        {shapes.map((shape, index) => {
          const paint = TONE_PAINTS[shape.tone]
          const rx = shape.radius * shape.width
          return (
            <rect
              className={paint === null ? undefined : classes[paint]}
              fill={paint === null ? `url(#${fade})` : undefined}
              height={shape.height}
              // A shape's place in the list is its own: the list never reorders.
              key={`${shape.x}-${index}`}
              opacity={shape.opacity}
              rx={rx}
              // The band is drawn stretched, so a corner is rounded by its width both ways.
              ry={rx * VISUALIZER_BAND.aspect}
              width={shape.width}
              x={shape.x}
              y={shape.y}
            />
          )
        })}
      </g>
    </svg>
  )
}
