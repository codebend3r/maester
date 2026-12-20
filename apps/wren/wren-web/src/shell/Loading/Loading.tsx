import { pickLoadingQuote } from '@raven/core'
import { useState } from 'react'
import { LoadingMark } from '@/components/LoadingMark/LoadingMark'
import { SIZES } from '@/theme/tokens'
import styles from '@/shell/Loading/Loading.module.scss'

/**
 * What shows while the account or a page's code is on its way: the mark with a ring turning
 * around it, and under it a line from a film, picked once and held for as long as it loads.
 */
export function Loading() {
  const [{ line, credit }] = useState(() => pickLoadingQuote())
  return (
    <section className={styles.loading}>
      <LoadingMark size={SIZES.signInMark} />
      <figure className={styles.quote}>
        <blockquote className={styles.line}>{line}</blockquote>
        <span aria-hidden="true" className={styles.rule} />
        <figcaption className={styles.credit}>{credit}</figcaption>
      </figure>
    </section>
  )
}
