import { type Letter, LETTERS } from '@raven/core'
import { LIBRARY_PAGE_COPY, RAIL_HOLD_MS } from '@raven/wren'
import { useRailScrub } from '@raven/wren-data'
import { type PointerEvent, useEffect, useRef } from 'react'
import styles from '@/screens/Collection/IndexRail.module.scss'

type RailPointer = PointerEvent<HTMLUListElement>

type IndexRailProps = { onLetter: (letter: Letter) => void }

/**
 * The A to Z rail down the right edge: a letter pressed jumps the list to the first artist under
 * it. A finger or a mouse button held on it shows its letter large and, slid up or down, takes
 * the list from letter to letter until it lets go.
 */
export function IndexRail({ onLetter }: IndexRailProps) {
  const { held, scrubTo, release } = useRailScrub({ marks: LETTERS, onMark: onLetter })
  const wait = useRef<number | undefined>(undefined)
  // Where the pointer last was, since it may move while the hold is waited for.
  const pointerY = useRef(0)
  useEffect(() => () => window.clearTimeout(wait.current), [])

  const scrub = (rail: HTMLUListElement) => {
    const { top, height } = rail.getBoundingClientRect()
    scrubTo({ y: pointerY.current - top, height })
  }
  const onPointerDown = ({ button, clientY, currentTarget, pointerId }: RailPointer) => {
    if (button !== 0) return
    pointerY.current = clientY
    window.clearTimeout(wait.current)
    wait.current = window.setTimeout(() => {
      // The slide goes on past the rail's edges, and its end presses no letter.
      currentTarget.setPointerCapture(pointerId)
      scrub(currentTarget)
    }, RAIL_HOLD_MS)
  }
  const onPointerMove = ({ clientY, currentTarget }: RailPointer) => {
    pointerY.current = clientY
    if (held !== null) scrub(currentTarget)
  }
  const letGo = () => {
    window.clearTimeout(wait.current)
    release()
  }

  return (
    <ul
      className={styles.rail}
      onPointerCancel={letGo}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={letGo}
    >
      {LETTERS.map((letter) => (
        <li className={styles.entry} key={letter}>
          <button
            aria-label={LIBRARY_PAGE_COPY.jumpTo(letter)}
            className={styles.letter}
            onClick={() => onLetter(letter)}
            type="button"
          >
            {letter}
          </button>
          {letter === held && (
            <span aria-hidden="true" className={styles.held}>
              {letter}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
