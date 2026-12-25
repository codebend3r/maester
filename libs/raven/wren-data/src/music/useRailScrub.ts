import { railMarkAt } from '@raven/wren'
import { useRef, useState } from 'react'

type UseRailScrubProps<Mark> = {
  marks: readonly Mark[]
  // Moves the list to a mark, each time the finger comes to another.
  onMark: (mark: Mark) => void
}

// Where the finger is on the rail, from its top.
type RailPoint = { y: number; height: number }

/**
 * A finger held on a list's rail and slid along it: `held` is the mark under it, which the rail
 * draws large, and null once it lets go. The list follows each mark the finger comes to.
 */
export const useRailScrub = <Mark>({ marks, onMark }: UseRailScrubProps<Mark>) => {
  const [held, setHeld] = useState<Mark | null>(null)
  // Read between renders, since several moves can come before the next one.
  const last = useRef<number | null>(null)
  const scrubTo = ({ y, height }: RailPoint) => {
    const at = railMarkAt({ y, height, count: marks.length })
    const mark = marks[at]
    if (mark === undefined || at === last.current) return
    last.current = at
    setHeld(mark)
    onMark(mark)
  }
  const release = () => {
    last.current = null
    setHeld(null)
  }
  return { held, scrubTo, release }
}
