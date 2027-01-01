import type { CartTitle } from '@raven/core'
import { BUTTON_TONES, Button, Icon, classNames } from '@raven/ui'
import type { KeyboardEvent, Ref } from 'react'
import { REQUEST_CART_COPY } from '@/components/RequestCart/copy'
import styles from '@/pages/RequestsCheckoutPage/CartRow.module.scss'
import { TitleFacts } from '@/pages/RequestsCheckoutPage/TitleFacts'
import type { GripProps } from '@/pages/RequestsCheckoutPage/useRowDrag'

// The keys that move a focused row's handle a place up or down.
const MOVE_KEYS: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1 }

type CartRowProps = {
  title: CartTitle
  // Its place in the list, and how many the list holds.
  at: number
  count: number
  // Whether it is below the budget's line.
  isOver: boolean
  isDragged: boolean
  ref: Ref<HTMLLIElement>
  grip: GripProps
  onMove: (by: number) => void
  onRemove: () => void
}

/**
 * One title in the cart: a handle to drag it by (or move it with the arrow
 * keys), its poster and name, and buttons to move it a place or take it out.
 * A title below the budget's line is dimmed: it waits for another day.
 */
export const CartRow = ({
  title,
  at,
  count,
  isOver,
  isDragged,
  ref,
  grip,
  onMove,
  onRemove,
}: CartRowProps) => {
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const by = MOVE_KEYS[event.key]
    if (by === undefined) return
    event.preventDefault()
    onMove(by)
  }
  return (
    <li
      ref={ref}
      className={classNames([styles.row, isOver && styles.over, isDragged && styles.dragged])}
    >
      <button
        type="button"
        className={styles.grip}
        aria-label={REQUEST_CART_COPY.dragFor(title.title)}
        title={REQUEST_CART_COPY.dragFor(title.title)}
        onKeyDown={onKeyDown}
        {...grip}
      >
        <Icon name="grip" />
      </button>
      <span className={styles.place} aria-hidden="true">
        {at + 1}
      </span>
      <TitleFacts title={title} className={styles.facts} />
      <span className={styles.actions}>
        <Button
          tone={BUTTON_TONES.ghost}
          icon="up"
          aria-label={REQUEST_CART_COPY.moveUpFor(title.title)}
          disabled={at === 0}
          onClick={() => onMove(-1)}
        />
        <Button
          tone={BUTTON_TONES.ghost}
          icon="down"
          aria-label={REQUEST_CART_COPY.moveDownFor(title.title)}
          disabled={at === count - 1}
          onClick={() => onMove(1)}
        />
        <Button tone={BUTTON_TONES.quiet} icon="close" onClick={onRemove}>
          {REQUEST_CART_COPY.remove}
        </Button>
      </span>
    </li>
  )
}
