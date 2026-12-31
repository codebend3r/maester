import { useEffect, useMemo, useRef, useState } from 'react'

import { useScreenFocusScope } from '@/layouts/focus'
import { GRID_ROWS, type GridRow } from '@/layouts/gridRows'
import type { useGrid } from '@/layouts/useGrid'
import type { JumpFocus } from '@/layouts/useJumpFocus'
import type { ShelfCard } from '@/queries/cards'
import { useGridFocus } from '@/stores/gridFocus'

/**
 * The key of what takes the focus as the grid opens: its first row's first card, or its first
 * section's heading.
 */
const firstKeyOf = (rows: readonly GridRow[]): string | null => {
  const [first] = rows
  if (first === undefined) return null
  return first.kind === GRID_ROWS.cards ? (first.cards[0]?.key ?? null) : first.key
}

type UseGridJumpsProps = Pick<ReturnType<typeof useGrid>, 'rows' | 'jumpTo'>

// A card jumped to, and which jump of the grid's it was.
type Jumped = { card: string; count: number }

// Where a TV grid puts the remote: on its first card as it opens, then on the card each jump lands on.
export const useGridJumps = ({ rows, jumpTo }: UseGridJumpsProps) => {
  /**
   * Each jump counts, the same card twice included. The count last handled is kept apart from
   * rendering, so the card jumped to asks for the focus once for its jump and never again as it
   * mounts afresh: scrolled back to, its bucket reopened, the grid sorted again.
   */
  const [jumped, setJumped] = useState<Jumped | null>(null)
  const handledJump = useRef(0)
  const claimJump = (count: number): boolean => {
    if (count <= handledJump.current) return false
    handledJump.current = count
    return true
  }
  const jumpOf = (card: ShelfCard): JumpFocus | null =>
    jumped !== null && card.key === jumped.card ? { count: jumped.count, claim: claimJump } : null

  /**
   * The first card, or bucket, takes the focus as the grid opens, and only then: once anything
   * on the screen has had it, a card drawn later (after a sort, or once a search finds some)
   * must not pull it from the viewer. The header hears its controls' focus as it bubbles up.
   */
  const { isOpening, settle } = useScreenFocusScope()
  const preferred = isOpening ? firstKeyOf(rows) : null

  // The card the remote on the rail would land on, brought into view before it does.
  const [marked, setMarked] = useState<string | null>(null)
  // What the rows draw from beyond `rows` itself, the one value while none of it changes.
  const drawn = useMemo(() => ({ jumped, marked, preferred }), [jumped, marked, preferred])
  const forget = useGridFocus((state) => state.forget)
  useEffect(() => forget, [forget])

  const focusCard = (card: string) => {
    settle()
    setMarked(null)
    setJumped((was) => ({ card, count: (was?.count ?? 0) + 1 }))
  }

  // Moves the remote to the card a jump lands on, from the latest count, so two presses before a render make two jumps.
  const landOn = (keys: ReadonlySet<string>) => {
    const card = jumpTo(keys)
    if (card !== null) focusCard(card)
  }

  // Leaves the rail for the card it brought into view, else for the one the remote came from.
  const leaveRail = () => {
    const card = marked ?? useGridFocus.getState().card?.key ?? firstKeyOf(rows)
    if (card !== null) focusCard(card)
  }

  // Brings a mark's first card into view, ringed, while the remote stays on the rail.
  const preview = (keys: ReadonlySet<string>) => setMarked(jumpTo(keys))

  return { isOpening, settle, preferred, marked, drawn, jumpOf, landOn, leaveRail, preview }
}
