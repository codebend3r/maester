import { oneOf } from '@/schema'

/**
 * The equalizers drawn over the lower half of Now Playing's cover, in every raven app and every
 * Wren. Each follows the live sound, a band of the spectrum a column, low to high.
 */
export const VISUALIZERS = {
  rounded: 'rounded',
  mirrored: 'mirrored',
  led: 'led',
  peakHold: 'peakHold',
  skyline: 'skyline',
} as const

export type Visualizer = (typeof VISUALIZERS)[keyof typeof VISUALIZERS]

// The order a picker lists them in, and a press on the cover steps through.
export const VISUALIZER_ORDER = [
  VISUALIZERS.rounded,
  VISUALIZERS.mirrored,
  VISUALIZERS.led,
  VISUALIZERS.peakHold,
  VISUALIZERS.skyline,
] as const satisfies readonly Visualizer[]

export const isVisualizer = oneOf(VISUALIZER_ORDER)

export const DEFAULT_VISUALIZER: Visualizer = VISUALIZERS.rounded

// The one after `visualizer` in `VISUALIZER_ORDER`, coming round to the first.
export const nextVisualizerOf = (visualizer: Visualizer): Visualizer =>
  VISUALIZER_ORDER[(VISUALIZER_ORDER.indexOf(visualizer) + 1) % VISUALIZER_ORDER.length] ??
  DEFAULT_VISUALIZER

/**
 * What each is called in a picker, and the setting that picks one, the same words in every app.
 * The setting names the cover, since raven's web app also has an equalizer that shapes the sound.
 */
export const VISUALIZER_COPY = {
  setting: 'Cover equalizer',
  hint: 'How the bars over the cover on Now Playing are drawn. They always follow the music.',
  labels: {
    [VISUALIZERS.rounded]: 'Rounded bars',
    [VISUALIZERS.mirrored]: 'Mirrored bars',
    [VISUALIZERS.led]: 'LED segments',
    [VISUALIZERS.peakHold]: 'Peak hold',
    [VISUALIZERS.skyline]: 'Skyline',
  },
} as const satisfies {
  setting: string
  hint: string
  labels: Record<Visualizer, string>
}

// The band of the cover an equalizer is drawn in: its lower half, twice as wide as it is tall.
export const VISUALIZER_BAND = { share: 0.5, aspect: 2 } as const

// How tall the band stands over a cover `size` wide, in whole points.
export const visualizerBandHeightOf = (size: number): number =>
  Math.round(size * VISUALIZER_BAND.share)

// How many bands of the sound each reads, low to high.
export const VISUALIZER_BANDS = {
  [VISUALIZERS.rounded]: 16,
  // 28 bars, each half the mirror of the other, so 14 bands.
  [VISUALIZERS.mirrored]: 14,
  [VISUALIZERS.led]: 12,
  [VISUALIZERS.peakHold]: 14,
  [VISUALIZERS.skyline]: 45,
} as const satisfies Record<Visualizer, number>

// What stands behind the shapes, over the cover: a fade up from the foot, a flat veil, a solid plate, or nothing.
export const VISUALIZER_SHADES = {
  fade: 'fade',
  veil: 'veil',
  plate: 'plate',
  none: 'none',
} as const

export type VisualizerShade = (typeof VISUALIZER_SHADES)[keyof typeof VISUALIZER_SHADES]

export const VISUALIZER_SHADE_OF = {
  [VISUALIZERS.rounded]: VISUALIZER_SHADES.fade,
  [VISUALIZERS.mirrored]: VISUALIZER_SHADES.veil,
  [VISUALIZERS.led]: VISUALIZER_SHADES.plate,
  [VISUALIZERS.peakHold]: VISUALIZER_SHADES.fade,
  [VISUALIZERS.skyline]: VISUALIZER_SHADES.none,
} as const satisfies Record<Visualizer, VisualizerShade>

/**
 * What a shape is painted with. `accent` is the app's own playing colour; the rest are fixed,
 * since they sit on a picture: `light` for the mirrored bars and the caps, the three lamps of the
 * LED columns, and the skyline's body, which fades toward the foot it rises from.
 */
export const VISUALIZER_TONES = {
  accent: 'accent',
  light: 'light',
  lampLow: 'lampLow',
  lampMid: 'lampMid',
  lampHigh: 'lampHigh',
  skyline: 'skyline',
} as const

export type VisualizerTone = (typeof VISUALIZER_TONES)[keyof typeof VISUALIZER_TONES]

// The fixed colours, for an app that paints from values; a web app's stylesheet carries the same in its tokens.
export const VISUALIZER_INKS = {
  light: '#e6e1d6',
  lampLow: '#8fcf9f',
  lampMid: '#e3b45f',
  lampHigh: '#d8414a',
  // The skyline's body at its top and at its foot.
  skylineTop: '#d8414a',
  skylineFoot: '#a8262f',
  // The shade's own colour: the fade and the veil thin it, the plate is it whole.
  shade: '#0a0e0d',
  plate: '#0f1816',
} as const

// How strong each shade and the skyline's ends are drawn.
export const VISUALIZER_OPACITIES = {
  fadeFoot: 0.65,
  veil: 0.55,
  unlit: 0.14,
  skylineTop: 0.85,
  skylineFoot: 0.35,
} as const

/**
 * One rectangle of an equalizer, in shares of the band: `x` and `width` of its width, `y` (from
 * the top) and `height` of its height. `radius` rounds its corners, as a share of its own width.
 */
export type VisualizerShape = {
  x: number
  y: number
  width: number
  height: number
  tone: VisualizerTone
  opacity: number
  radius: number
}

// The least a column shows, so a quiet passage never flattens it away.
const FLOOR = 0.08

// How much of its height a peak's cap falls in a second once the sound drops under it.
const PEAK_FALL_PER_SECOND = 0.45

// The LED columns' lamps, bottom to top, and where they turn amber and red.
const LED_SEGMENTS = 12
const LED_AMBER_FROM = 0.55
const LED_RED_FROM = 0.8
// How much of a lamp's slot the lamp fills; the rest is the dark line over it.
const LED_LAMP_SHARE = 0.75

// How far the mirrored bars shrink toward the edges: the outermost stands at 45% of the middle's.
const MIRROR_EDGE_DROP = 0.55

const clamp = (value: number): number => Math.min(1, Math.max(0, value))
const raised = (level: number): number => FLOOR + (1 - FLOOR) * clamp(level)

// The frame every equalizer but the skyline keeps clear around its columns, and the gap between them, in shares of the band.
type Frame = { padX: number; padY: number; gap: number; radius: number }

const FRAMES = {
  [VISUALIZERS.rounded]: { padX: 12 / 360, padY: 12 / 180, gap: 6 / 360, radius: 0.2 },
  [VISUALIZERS.mirrored]: { padX: 16 / 360, padY: 16 / 180, gap: 4 / 360, radius: 0.25 },
  [VISUALIZERS.led]: { padX: 14 / 360, padY: 14 / 180, gap: 6 / 360, radius: 0 },
  [VISUALIZERS.peakHold]: { padX: 14 / 360, padY: 12 / 180, gap: 8 / 360, radius: 0.12 },
  [VISUALIZERS.skyline]: { padX: 0, padY: 0, gap: 0, radius: 0 },
} as const satisfies Record<Visualizer, Frame>

// The peak cap's height and the skyline's top line, in shares of the band's height.
const CAP_HEIGHT = 4 / 180
const SKYLINE_CAP_HEIGHT = 0.03

type ColumnsOfProps = { frame: Frame; count: number }
type Column = { x: number; width: number }

// `count` columns side by side inside the frame.
const columnsOf = ({ frame, count }: ColumnsOfProps): Column[] => {
  const width = (1 - 2 * frame.padX - frame.gap * (count - 1)) / count
  return Array.from({ length: count }, (_, index) => ({
    x: frame.padX + index * (width + frame.gap),
    width,
  }))
}

type DrawProps = {
  // One level per band, 0 to 1, low to high; a band with none reads as silent.
  levels: readonly number[]
  // The peaks `heldPeaksOf` keeps, which only Peak hold draws.
  peaks: readonly number[]
}

const roundedOf = ({ levels }: DrawProps): VisualizerShape[] => {
  const frame = FRAMES[VISUALIZERS.rounded]
  const room = 1 - frame.padY
  return columnsOf({ frame, count: VISUALIZER_BANDS[VISUALIZERS.rounded] }).map(
    ({ x, width }, band) => {
      const height = room * raised(levels[band] ?? 0)
      return {
        x,
        width,
        y: room - height,
        height,
        tone: VISUALIZER_TONES.accent,
        opacity: 1,
        radius: frame.radius,
      }
    },
  )
}

// The band a mirrored bar reads: the lowest in the middle, climbing toward both edges.
const mirroredBandOf = (bar: number): number => {
  const bands = VISUALIZER_BANDS[VISUALIZERS.mirrored]
  return bar < bands ? bands - 1 - bar : bar - bands
}

const mirroredOf = ({ levels }: DrawProps): VisualizerShape[] => {
  const frame = FRAMES[VISUALIZERS.mirrored]
  const count = VISUALIZER_BANDS[VISUALIZERS.mirrored] * 2
  const room = 1 - 2 * frame.padY
  const middle = (count - 1) / 2
  return columnsOf({ frame, count }).map(({ x, width }, bar) => {
    const reach = 1 - (Math.abs(bar - middle) / middle) * MIRROR_EDGE_DROP
    const height = room * reach * raised(levels[mirroredBandOf(bar)] ?? 0)
    return {
      x,
      width,
      y: 0.5 - height / 2,
      height,
      tone: VISUALIZER_TONES.light,
      opacity: 1,
      radius: frame.radius,
    }
  })
}

// The lamp a share of the way up a column wears.
const lampToneOf = (share: number): VisualizerTone => {
  if (share >= LED_RED_FROM) return VISUALIZER_TONES.lampHigh
  if (share >= LED_AMBER_FROM) return VISUALIZER_TONES.lampMid
  return VISUALIZER_TONES.lampLow
}

const ledOf = ({ levels }: DrawProps): VisualizerShape[] => {
  const frame = FRAMES[VISUALIZERS.led]
  const slot = (1 - 2 * frame.padY) / LED_SEGMENTS
  return columnsOf({ frame, count: VISUALIZER_BANDS[VISUALIZERS.led] }).flatMap(
    ({ x, width }, band) => {
      // A playing column keeps its lowest lamp lit, as a deck's does.
      const lit = Math.max(1, Math.round(clamp(levels[band] ?? 0) * LED_SEGMENTS))
      return Array.from({ length: LED_SEGMENTS }, (_, segment) => ({
        x,
        width,
        y: 1 - frame.padY - (segment + 1) * slot + slot * (1 - LED_LAMP_SHARE),
        height: slot * LED_LAMP_SHARE,
        tone: lampToneOf(segment / LED_SEGMENTS),
        opacity: segment < lit ? 1 : VISUALIZER_OPACITIES.unlit,
        radius: frame.radius,
      }))
    },
  )
}

const peakHoldOf = ({ levels, peaks }: DrawProps): VisualizerShape[] => {
  const frame = FRAMES[VISUALIZERS.peakHold]
  const room = 1 - 2 * frame.padY
  const foot = 1 - frame.padY
  return columnsOf({ frame, count: VISUALIZER_BANDS[VISUALIZERS.peakHold] }).flatMap(
    ({ x, width }, band) => {
      const level = raised(levels[band] ?? 0)
      const height = room * level
      // The cap never sinks into its bar.
      const peak = Math.max(level, clamp(peaks[band] ?? 0))
      return [
        {
          x,
          width,
          y: foot - height,
          height,
          tone: VISUALIZER_TONES.accent,
          opacity: 0.9,
          radius: frame.radius,
        },
        {
          x,
          width,
          y: foot - room * peak - CAP_HEIGHT,
          height: CAP_HEIGHT,
          tone: VISUALIZER_TONES.light,
          opacity: 1,
          radius: frame.radius,
        },
      ]
    },
  )
}

const skylineOf = ({ levels }: DrawProps): VisualizerShape[] => {
  const count = VISUALIZER_BANDS[VISUALIZERS.skyline]
  const width = 1 / count
  return Array.from({ length: count }).flatMap((_, band) => {
    const height = raised(levels[band] ?? 0)
    const x = band * width
    return [
      { x, width, y: 1 - height, height, tone: VISUALIZER_TONES.skyline, opacity: 1, radius: 0 },
      {
        x,
        width,
        y: 1 - height,
        height: SKYLINE_CAP_HEIGHT,
        tone: VISUALIZER_TONES.light,
        opacity: 1,
        radius: 0,
      },
    ]
  })
}

const DRAWINGS = {
  [VISUALIZERS.rounded]: roundedOf,
  [VISUALIZERS.mirrored]: mirroredOf,
  [VISUALIZERS.led]: ledOf,
  [VISUALIZERS.peakHold]: peakHoldOf,
  [VISUALIZERS.skyline]: skylineOf,
} as const satisfies Record<Visualizer, (props: DrawProps) => VisualizerShape[]>

type VisualizerShapesOfProps = DrawProps & { visualizer: Visualizer }

/**
 * An equalizer's rectangles for one reading of the sound, in shares of its band. Each
 * visualizer always returns the same number of shapes in the same order, whatever the levels, so
 * a drawing keeps one element a shape and only moves it.
 */
export const visualizerShapesOf = ({
  visualizer,
  levels,
  peaks,
}: VisualizerShapesOfProps): VisualizerShape[] => DRAWINGS[visualizer]({ levels, peaks })

type HeldPeaksOfProps = {
  // The peaks as they stood at the last reading; empty before the first.
  peaks: readonly number[]
  levels: readonly number[]
  // How long ago the last reading was.
  elapsedMs: number
}

/**
 * Peak hold's memory: each band's cap jumps to a level that passes it, and otherwise drifts
 * down at `PEAK_FALL_PER_SECOND` until the sound meets it again.
 */
export const heldPeaksOf = ({ peaks, levels, elapsedMs }: HeldPeaksOfProps): number[] => {
  const fall = (PEAK_FALL_PER_SECOND * Math.max(0, elapsedMs)) / 1000
  return levels.map((level, band) => Math.max(raised(level), clamp((peaks[band] ?? 0) - fall)))
}

// How fast the slowest band of the stand-in sways, in turns a second, and how much faster each next one does.
const SWAY_BASE_HZ = 0.6
const SWAY_STEP_HZ = 0.17

type SwayedLevelsOfProps = { count: number; timeMs: number }

/**
 * Levels for a player that measures no sound (a TV's, which plays music through its video
 * player): each band sways on two beats of its own, the low bands standing taller, so the
 * equalizer still moves while the track plays. It is a stand-in, not a reading of the music.
 */
export const swayedLevelsOf = ({ count, timeMs }: SwayedLevelsOfProps): number[] => {
  const seconds = timeMs / 1000
  return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, band) => {
    const pace = SWAY_BASE_HZ + ((band * 37) % 7) * SWAY_STEP_HZ
    const slow = Math.sin(2 * Math.PI * (pace * seconds + ((band * 53) % 11) / 11))
    const quick = Math.sin(2 * Math.PI * (pace * 2.3 * seconds + ((band * 29) % 13) / 13))
    const tilt = 1 - (0.35 * band) / Math.max(1, count - 1)
    return clamp((0.5 + 0.32 * slow + 0.18 * quick) * tilt)
  })
}

/**
 * A visualizer's shapes with nothing measuring the sound: each column at a fixed height of its
 * own, so the drawing reads as an equalizer while it stands still.
 */
export const restShapesOf = (visualizer: Visualizer): VisualizerShape[] => {
  const levels = swayedLevelsOf({ count: VISUALIZER_BANDS[visualizer], timeMs: 0 })
  return visualizerShapesOf({ visualizer, levels, peaks: levels })
}
