import type { RequestBudget, RequestCart } from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { ALERT_TONES, Alert } from '@/components/Alert/Alert'
import { BackButton, HOME } from '@/components/BackButton/BackButton'
import { PageTitle } from '@/components/PageTitle/PageTitle'
import { Bone, Loading } from '@/components/Skeleton/Skeleton'
import { REQUEST_CART_COPY } from '@/components/RequestCart/copy'
import { requestCartQuery } from '@/lib/queries'
import { useCheckOutCart } from '@/lib/requestCart'
import { CheckoutOutcomes } from '@/pages/RequestsCheckoutPage/CheckoutOutcomes'
import { FilledCart } from '@/pages/RequestsCheckoutPage/FilledCart'
import type { Checkout } from '@/pages/RequestsCheckoutPage/RequestAll'
import styles from '@/pages/RequestsCheckoutPage/RequestsCheckoutPage.module.scss'

const nextAtFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

type BudgetNoteProps = { budget: RequestBudget }

// What a member may request today, and when more come back once none are left.
const LimitedBudget = ({ budget }: BudgetNoteProps) => (
  <p className={styles.budget}>
    <strong>{REQUEST_CART_COPY.budget({ left: budget.left, limit: budget.limit })}</strong>
    {budget.nextAt !== null &&
      ` ${REQUEST_CART_COPY.nextAt(nextAtFormat.format(new Date(budget.nextAt)))}`}
  </p>
)

const UnlimitedBudget = () => <p className={styles.budget}>{REQUEST_CART_COPY.unlimited}</p>

const BUDGET_KINDS = { limited: 'limited', unlimited: 'unlimited' } as const

type BudgetKind = (typeof BUDGET_KINDS)[keyof typeof BUDGET_KINDS]

const BUDGET_NOTES = {
  [BUDGET_KINDS.limited]: LimitedBudget,
  [BUDGET_KINDS.unlimited]: UnlimitedBudget,
} as const satisfies Record<BudgetKind, ComponentType<BudgetNoteProps>>

// What the caller may request today, over the list.
const BudgetNote = ({ budget }: BudgetNoteProps) => {
  const Note = BUDGET_NOTES[budget.isUnlimited ? BUDGET_KINDS.unlimited : BUDGET_KINDS.limited]
  return <Note budget={budget} />
}

const ReadingCart = () => (
  <Loading label={REQUEST_CART_COPY.loading}>
    <Bone shape="heading" />
    <Bone shape="heading" />
    <Bone shape="heading" />
  </Loading>
)

const EmptyCart = () => <p className={styles.message}>{REQUEST_CART_COPY.empty}</p>

const CART_STATES = { reading: 'reading', empty: 'empty', filled: 'filled' } as const

type CartState = (typeof CART_STATES)[keyof typeof CART_STATES]

type CartViewProps = { cart: RequestCart | undefined; checkout: Checkout }

const FilledView = ({ cart, checkout }: CartViewProps) =>
  cart !== undefined && <FilledCart cart={cart} checkout={checkout} />

const CART_VIEWS = {
  [CART_STATES.reading]: ReadingCart,
  [CART_STATES.empty]: EmptyCart,
  [CART_STATES.filled]: FilledView,
} as const satisfies Record<CartState, ComponentType<CartViewProps>>

const cartStateOf = (cart: RequestCart | undefined): CartState => {
  if (cart === undefined) return CART_STATES.reading
  return cart.titles.length === 0 ? CART_STATES.empty : CART_STATES.filled
}

/**
 * `/requests/checkout`: every title in the account's request cart, in the
 * order they will be requested, with the budget over them and its line drawn
 * where it runs out, so it is plain what Request all sends and what waits.
 * Whoever manages Raven has no budget, so no line. What the last checkout did
 * shows under the button.
 */
export const RequestsCheckoutPage = () => {
  const cart = useQuery(requestCartQuery)
  const checkout = useCheckOutCart()
  const View = CART_VIEWS[cartStateOf(cart.data)]
  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <BackButton fallback={HOME} className={styles.back} />
        <hgroup className={styles.heading}>
          <PageTitle icon="cart">{REQUEST_CART_COPY.pageTitle}</PageTitle>
          <p className={styles.intro}>{REQUEST_CART_COPY.intro}</p>
          {cart.data !== undefined && <BudgetNote budget={cart.data.budget} />}
        </hgroup>
      </header>
      {cart.isError && <Alert tone={ALERT_TONES.error}>{cart.error.message}</Alert>}
      <View cart={cart.data} checkout={checkout} />
      {checkout.data !== undefined && checkout.data.outcomes.length > 0 && (
        <CheckoutOutcomes outcomes={checkout.data.outcomes} />
      )}
    </section>
  )
}
