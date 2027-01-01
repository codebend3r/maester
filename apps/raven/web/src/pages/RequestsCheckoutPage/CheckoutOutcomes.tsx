import { type CheckoutOutcome, requestKeyOf } from '@raven/core'
import { useId } from 'react'
import { REQUEST_CART_COPY } from '@/components/RequestCart/copy'
import styles from '@/pages/RequestsCheckoutPage/CheckoutOutcomes.module.scss'

type CheckoutOutcomesProps = { outcomes: readonly CheckoutOutcome[] }

// What the last checkout did with each title it reached.
export const CheckoutOutcomes = ({ outcomes }: CheckoutOutcomesProps) => {
  const headingId = useId()
  return (
    <section className={styles.outcomes} aria-labelledby={headingId} aria-live="polite">
      <h2 id={headingId} className={styles.heading}>
        {REQUEST_CART_COPY.results}
      </h2>
      <ul className={styles.list}>
        {outcomes.map((done) => (
          <li key={requestKeyOf(done)} className={styles.outcome} data-outcome={done.outcome}>
            <span className={styles.title}>{done.title}</span>
            <span className={styles.kind}>{REQUEST_CART_COPY.outcomes[done.outcome]}</span>
            {done.message !== null && <span className={styles.message}>{done.message}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}
