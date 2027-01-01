import { type ComponentProps, type PointerEvent, useRef, useState } from 'react'
import { type Move, dropIndexOf } from '@/pages/RequestsCheckoutPage/moveTitle'

// A row being dragged: where it started, where it would land now, and every row's middle as it started.
type Drag = Move & { middles: readonly number[] }

export type GripProps = Pick<
  ComponentProps<'button'>,
  'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'
>

type UseRowDragProps = {
  // Every row's key, in the list's order.
  keys: readonly string[]
  // The row let go, and where; the list itself is the caller's to change.
  onDrop: (move: Move) => void
}

/**
 * Dragging a list's rows by a handle: `drag` is the move under way, which the
 * caller draws its rows by, `rowRef` keeps where each row is, and `gripOf` is
 * what the handle of the row at a place listens to.
 */
export const useRowDrag = ({ keys, onDrop }: UseRowDragProps) => {
  const rows = useRef(new Map<string, HTMLElement>())
  const [drag, setDrag] = useState<Drag | null>(null)

  const rowRef = (key: string) => (row: HTMLElement | null) => {
    if (row === null) return undefined
    rows.current.set(key, row)
    return () => {
      rows.current.delete(key)
    }
  }

  const middleOf = (key: string): number => {
    const row = rows.current.get(key)
    if (row === undefined) return 0
    const { top, height } = row.getBoundingClientRect()
    return top + height / 2
  }

  const follow = (event: PointerEvent<HTMLButtonElement>) => {
    if (drag === null) return
    const to = dropIndexOf({ middles: drag.middles, from: drag.from, pointerY: event.clientY })
    if (to !== drag.to) setDrag({ ...drag, to })
  }

  const drop = () => {
    if (drag === null) return
    setDrag(null)
    onDrop({ from: drag.from, to: drag.to })
  }

  const gripOf = (from: number): GripProps => ({
    onPointerDown: (event) => {
      event.currentTarget.setPointerCapture(event.pointerId)
      setDrag({ from, to: from, middles: keys.map(middleOf) })
    },
    onPointerMove: follow,
    onPointerUp: drop,
    onPointerCancel: drop,
  })

  return { drag, rowRef, gripOf }
}
