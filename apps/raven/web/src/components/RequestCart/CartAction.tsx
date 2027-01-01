import {
  type CartTitle,
  REQUEST_CART_MOST,
  type RequestCart,
  UPCOMING_KINDS,
  type UpcomingTitle,
  isInCart,
} from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { useQuery } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { REQUEST_CART_COPY } from '@/components/RequestCart/copy'
import styles from '@/components/RequestCart/CartAction.module.scss'
import { requestCartQuery } from '@/lib/queries'
import { useAddToCart, useRemoveFromCart } from '@/lib/requestCart'

// Where a title nobody requested stands with the viewer's cart: in it, the cart full, or free to add.
const CART_STANDINGS = { inCart: 'inCart', full: 'full', open: 'open' } as const

type CartStanding = (typeof CART_STANDINGS)[keyof typeof CART_STANDINGS]

type StandingOfProps = { title: UpcomingTitle; cart: RequestCart }

const standingOf = ({ title, cart }: StandingOfProps): CartStanding => {
  if (isInCart({ titles: cart.titles, ask: title })) return CART_STANDINGS.inCart
  return cart.titles.length >= REQUEST_CART_MOST ? CART_STANDINGS.full : CART_STANDINGS.open
}

// What the cart keeps of a title; one the server gave no kind is named by its type alone.
const cartTitleOf = ({
  type,
  tmdbId,
  title,
  kind = UPCOMING_KINDS[type],
  released,
  poster,
}: UpcomingTitle): CartTitle => ({ type, tmdbId, title, kind, released, poster })

type CartActionProps = { title: UpcomingTitle }

const InCartAction = ({ title }: CartActionProps) => {
  const remove = useRemoveFromCart()
  return (
    <Button
      tone={BUTTON_TONES.quiet}
      icon="check"
      className={styles.action}
      aria-label={REQUEST_CART_COPY.removeFor(title.title)}
      disabled={remove.isPending}
      onClick={() => remove.mutate(title)}
    >
      {REQUEST_CART_COPY.inCart}
    </Button>
  )
}

const FullAction = () => (
  <Button
    icon="cart"
    className={styles.action}
    disabled
    title={REQUEST_CART_COPY.full(REQUEST_CART_MOST)}
  >
    {REQUEST_CART_COPY.add}
  </Button>
)

const OpenAction = ({ title }: CartActionProps) => {
  const add = useAddToCart()
  return (
    <Button
      tone={BUTTON_TONES.primary}
      icon="cart"
      className={styles.action}
      aria-label={REQUEST_CART_COPY.addFor(title.title)}
      disabled={add.isPending}
      onClick={() => add.mutate(cartTitleOf(title))}
    >
      {REQUEST_CART_COPY.add}
    </Button>
  )
}

const CART_ACTIONS = {
  [CART_STANDINGS.inCart]: InCartAction,
  [CART_STANDINGS.full]: FullAction,
  [CART_STANDINGS.open]: OpenAction,
} as const satisfies Record<CartStanding, ComponentType<CartActionProps>>

/**
 * The button on a title no library holds that puts it in the viewer's request cart, or takes it
 * out again. Nothing until the cart is read, as from a server that keeps none.
 */
export const CartAction = ({ title }: CartActionProps) => {
  const { data: cart } = useQuery(requestCartQuery)
  const Action = cart && CART_ACTIONS[standingOf({ title, cart })]
  return Action !== undefined && <Action title={title} />
}
