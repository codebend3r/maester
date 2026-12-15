import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import { ringSweepOf } from '@/item/ring'

const HALVES = { right: 'right', left: 'left' } as const

type Half = (typeof HALVES)[keyof typeof HALVES]

/**
 * Where a half's pieces sit, in radii from the left: the window that shows that half of the
 * ring, the square that turns inside it, the half of that square that is inked, and the ring
 * inside the inked half. The right half turns its left side into view, and the left its right.
 */
const HALF_PLACES = {
  [HALVES.right]: { clip: 1, turn: -1, ink: 0, ring: 0 },
  [HALVES.left]: { clip: 0, turn: 0, ink: 1, ring: -1 },
} as const satisfies Record<Half, Record<string, number>>

type RingShape = {
  // The ring's width and height.
  size: number
  thickness: number
  colour: string
}

type HalfArcProps = RingShape & { half: Half; degrees: number }

// One half of the arc: a half ring turned into its window by `degrees`, from 0 to 180.
const HalfArc = ({ half, degrees, size, thickness, colour }: HalfArcProps) => {
  const radius = size / 2
  const place = HALF_PLACES[half]
  return (
    <View style={[styles.piece, { left: place.clip * radius, width: radius, height: size }]}>
      <View
        style={[
          styles.piece,
          {
            left: place.turn * radius,
            width: size,
            height: size,
            transform: [{ rotate: `${degrees}deg` }],
          },
        ]}
      >
        <View style={[styles.piece, { left: place.ink * radius, width: radius, height: size }]}>
          <View
            style={[
              styles.piece,
              {
                left: place.ring * radius,
                width: size,
                height: size,
                borderRadius: radius,
                borderWidth: thickness,
                borderColor: colour,
              },
            ]}
          />
        </View>
      </View>
    </View>
  )
}

type RingProps = RingShape & {
  // How much of the ring the arc covers, from 0 to 1, clockwise from the top.
  fraction: number
  // The ring under the arc.
  track: string
  // What sits inside the ring: a number, or nothing.
  children?: ReactNode
}

/**
 * A ring with an arc drawn part of the way round it, built from half rings behind two windows,
 * as React Native has no arcs and this app no SVG.
 */
export const Ring = ({ size, thickness, colour, fraction, track, children }: RingProps) => {
  const sweep = ringSweepOf(fraction)
  const shape = { size, thickness, colour }
  return (
    <View style={[styles.ring, { width: size, height: size }]}>
      <View
        style={[
          styles.piece,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: thickness,
            borderColor: track,
          },
        ]}
      />
      <HalfArc half={HALVES.right} degrees={sweep.right} {...shape} />
      <HalfArc half={HALVES.left} degrees={sweep.left} {...shape} />
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  ring: { alignItems: 'center', justifyContent: 'center' },
  piece: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
})
