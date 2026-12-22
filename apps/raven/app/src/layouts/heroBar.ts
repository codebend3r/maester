// The most titles the bar names all at once; with more, only the one up is named.
const NAMED_MOST = 6

// How much of the bar a lone name may run along, and so how near the end one turns to face back.
const LONE_ROOM = 0.3

// The side of the bar a name is placed from.
export const NAME_SIDES = { left: 'left', right: 'right' } as const

type NameSide = (typeof NAME_SIDES)[keyof typeof NAME_SIDES]

// A title's name under the bar: how far in it starts from its side, and the room it has, as shares of the bar.
export type BarName = { index: number; side: NameSide; offset: number; room: number }

type BarNamesOfProps = { count: number; at: number }

const loneNameOf = ({ count, at }: BarNamesOfProps): BarName =>
  at / count > 1 - LONE_ROOM
    ? { index: at, side: NAME_SIDES.right, offset: (count - 1 - at) / count, room: LONE_ROOM }
    : { index: at, side: NAME_SIDES.left, offset: at / count, room: LONE_ROOM }

/**
 * The names under the hero's bar, which has a piece a title: each under its own piece while
 * there are few enough to read, else the one up alone, which near the bar's end is placed from
 * the right so it never runs off the screen. One title has no bar, and so no name.
 */
export const barNamesOf = ({ count, at }: BarNamesOfProps): BarName[] => {
  if (count < 2) return []
  if (count > NAMED_MOST) return [loneNameOf({ count, at })]
  return Array.from({ length: count }, (_, index) => ({
    index,
    side: NAME_SIDES.left,
    offset: index / count,
    room: 1 / count,
  }))
}
