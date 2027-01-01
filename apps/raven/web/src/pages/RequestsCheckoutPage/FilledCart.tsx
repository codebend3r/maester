import { type RequestCart, cartLineOf, requestKeyOf } from '@raven/core'
import { Fragment, useState } from 'react'
import { ALERT_TONES, Alert } from '@/components/Alert/Alert'
import { REQUEST_CART_COPY } from '@/components/RequestCart/copy'
import { useOrderCart, useRemoveFromCart } from '@/lib/requestCart'
import { CartRow } from '@/pages/RequestsCheckoutPage/CartRow'
import styles from '@/pages/RequestsCheckoutPage/FilledCart.module.scss'
import { type Checkout, RequestAll } from '@/pages/RequestsCheckoutPage/RequestAll'
import { type Move, moved } from '@/pages/RequestsCheckoutPage/moveTitle'
import { useRowDrag } from '@/pages/RequestsCheckoutPage/useRowDrag'

type BudgetLineProps = { left: number; over: number }

// The budget's line across the list: above it is requested, below it waits.
const BudgetLine = ({ left, over }: BudgetLineProps) => (
  <li className={styles.line}>
    <span className={styles.lineLabel}>{REQUEST_CART_COPY.line({ left })}</span>
    <span className={styles.lineNote}>{REQUEST_CART_COPY.overLine({ over })}</span>
  </li>
)

type FilledCartProps = { cart: RequestCart; checkout: Checkout }

/**
 * The cart's titles in request order, the budget's line after as many as it
 * allows, and the button that requests everything above the line. Dragging a
 * row by its handle moves it as the pointer goes and keeps the new order when
 * it is let go; the arrow keys on a handle, and each row's own buttons, move
 * it a place at once.
 */
export const FilledCart = ({ cart, checkout }: FilledCartProps) => {
  const order = useOrderCart()
  const remove = useRemoveFromCart()
  const [announcement, setAnnouncement] = useState('')
  const count = cart.titles.length
  const line = cartLineOf({ count, budget: cart.budget })

  const move = ({ from, to }: Move) => {
    const title = cart.titles[from]
    if (title === undefined || from === to || to < 0 || to >= count) return
    order.mutate(moved({ titles: cart.titles, from, to }))
    setAnnouncement(REQUEST_CART_COPY.movedTo({ title: title.title, at: to + 1, count }))
  }

  const { drag, rowRef, gripOf } = useRowDrag({
    keys: cart.titles.map(requestKeyOf),
    onDrop: move,
  })
  const shown =
    drag === null ? cart.titles : moved({ titles: cart.titles, from: drag.from, to: drag.to })

  return (
    <>
      <ol className={styles.list}>
        {shown.map((title, at) => {
          const key = requestKeyOf(title)
          // Its place in the cart as kept, which a drag under way has not changed yet.
          const from = cart.titles.indexOf(title)
          return (
            <Fragment key={key}>
              {at === line && <BudgetLine left={line} over={count - line} />}
              <CartRow
                ref={rowRef(key)}
                title={title}
                at={at}
                count={count}
                isOver={at >= line}
                isDragged={drag !== null && drag.from === from}
                grip={gripOf(from)}
                onMove={(by) => move({ from, to: from + by })}
                onRemove={() => remove.mutate(title)}
              />
            </Fragment>
          )
        })}
      </ol>
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
      {order.isError && <Alert tone={ALERT_TONES.error}>{order.error.message}</Alert>}
      <RequestAll checkout={checkout} count={line} isDragging={drag !== null} />
    </>
  )
}
