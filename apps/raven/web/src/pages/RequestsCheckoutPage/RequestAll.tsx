import { BUTTON_TONES, Button } from '@raven/ui'
import { ALERT_TONES, Alert } from '@/components/Alert/Alert'
import { REQUEST_CART_COPY } from '@/components/RequestCart/copy'
import type { useCheckOutCart } from '@/lib/requestCart'
import styles from '@/pages/RequestsCheckoutPage/RequestAll.module.scss'

export type Checkout = ReturnType<typeof useCheckOutCart>

type RequestAllProps = {
  checkout: Checkout
  // How many titles are above the budget's line.
  count: number
  isDragging: boolean
}

// The button that requests everything above the budget's line, and why it failed when it did.
export const RequestAll = ({ checkout, count, isDragging }: RequestAllProps) => (
  <footer className={styles.foot}>
    <Button
      tone={BUTTON_TONES.primary}
      size="large"
      icon="download"
      className={styles.button}
      disabled={count === 0 || checkout.isPending || isDragging}
      onClick={() => checkout.mutate()}
    >
      <span className={styles.label}>
        {checkout.isPending ? REQUEST_CART_COPY.requesting : REQUEST_CART_COPY.requestAll}
      </span>
      <span className={styles.count}>
        {count === 0
          ? REQUEST_CART_COPY.nothingToRequest
          : REQUEST_CART_COPY.requestAllCount({ count })}
      </span>
    </Button>
    {checkout.isError && (
      <Alert tone={ALERT_TONES.error}>
        {REQUEST_CART_COPY.failed} {checkout.error.message}
      </Alert>
    )}
  </footer>
)
