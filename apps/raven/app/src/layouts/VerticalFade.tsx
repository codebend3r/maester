import type { StyleProp, ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

/** One stop of a fade: how far down the box it stands, 0 at the top to 1 at the foot, and how much of the colour shows there. */
export type FadeStop = { offset: number; opacity: number }

type ShadeStopsOfProps = {
  /** How dark the top edge is. */
  top: number
  /** Where the top's shade has cleared. */
  topEnd: number
  /** Where the foot's shade starts. */
  from: number
  /** How dark the foot is. */
  dark: number
}

/** A shade dark at the top for title art, clear through the middle and dark at the foot under the words. */
export const shadeStopsOf = ({ top, topEnd, from, dark }: ShadeStopsOfProps): FadeStop[] => [
  { offset: 0, opacity: top },
  { offset: topEnd, opacity: 0 },
  { offset: from, opacity: 0 },
  { offset: 1, opacity: dark },
]

type VerticalFadeProps = {
  /** The gradient's id, one per kind of box it lies over. */
  id: string
  colour: string
  /** The stops from the top down, each at its own offset. */
  stops: readonly FadeStop[]
  width: number
  height: number
  style?: StyleProp<ViewStyle>
}

/** A colour fading down a box through its stops, laid over a picture. */
export const VerticalFade = ({ id, colour, stops, width, height, style }: VerticalFadeProps) => (
  <Svg height={height} style={style} width={width}>
    <Defs>
      <LinearGradient id={id} x1="0" x2="0" y1="0" y2="1">
        {stops.map((stop) => (
          <Stop
            key={stop.offset}
            offset={stop.offset}
            stopColor={colour}
            stopOpacity={stop.opacity}
          />
        ))}
      </LinearGradient>
    </Defs>
    <Rect fill={`url(#${id})`} height={height} width={width} x={0} y={0} />
  </Svg>
)
