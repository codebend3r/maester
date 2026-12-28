import Svg, { Circle } from 'react-native-svg'

// How thick a ring's line stands, as a share of the ring's width, unless it says.
const RING_LINE_SHARE = 0.1

type RingProps = {
  size: number
  // How far round the arc goes, from 0 to 1.
  share: number
  arc: string
  track: string
  // How thick its line stands, in points.
  line?: number
}

// A ring whose arc runs clockwise from the top as far round as `share`, over the rest of its round.
export const Ring = ({ size, share, arc, track, line = size * RING_LINE_SHARE }: RingProps) => {
  const centre = size / 2
  const radius = centre - line / 2
  const round = 2 * Math.PI * radius
  return (
    <Svg height={size} width={size}>
      <Circle cx={centre} cy={centre} fill="none" r={radius} stroke={track} strokeWidth={line} />
      {share > 0 && (
        <Circle
          cx={centre}
          cy={centre}
          fill="none"
          r={radius}
          stroke={arc}
          strokeDasharray={[round * Math.min(1, share), round]}
          strokeLinecap="round"
          strokeWidth={line}
          transform={`rotate(-90 ${centre} ${centre})`}
        />
      )}
    </Svg>
  )
}
