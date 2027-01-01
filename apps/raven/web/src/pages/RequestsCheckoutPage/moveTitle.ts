// A row taken from one place in the list to another.
export type Move = { from: number; to: number }

type MovedProps<T> = Move & { titles: readonly T[] }

// `titles` with the one at `from` taken out and put back at `to`, clamped to the list.
export const moved = <T>({ titles, from, to }: MovedProps<T>): T[] => {
  const title = titles[from]
  if (title === undefined) return [...titles]
  const rest = titles.toSpliced(from, 1)
  const at = Math.max(0, Math.min(to, rest.length))
  return rest.toSpliced(at, 0, title)
}

type DropIndexProps = {
  // Each row's vertical middle as the drag began, in list order.
  middles: readonly number[]
  from: number
  pointerY: number
}

// Where a dragged row lands: after every other row whose middle the pointer has passed.
export const dropIndexOf = ({ middles, from, pointerY }: DropIndexProps): number =>
  middles.filter((middle, at) => at !== from && middle < pointerY).length
