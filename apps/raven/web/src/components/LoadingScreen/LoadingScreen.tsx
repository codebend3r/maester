import { pickLoadingQuote } from '@raven/core'
import { useState } from 'react'
import { RavenLoader } from '@/components/RavenLoader/RavenLoader'
import styles from '@/components/LoadingScreen/LoadingScreen.module.scss'

/**
 * The whole page while the account or a page's code is on its way: the mark drawing itself,
 * and under it a line from a film, picked once and held for as long as the page loads.
 */
export const LoadingScreen = () => {
  const [{ line, credit }] = useState(() => pickLoadingQuote())
  return (
    <section className={styles.screen}>
      <RavenLoader shouldShowLabel={false} />
      <figure className={styles.quote}>
        <blockquote className={styles.line}>{line}</blockquote>
        <span aria-hidden="true" className={styles.rule} />
        <figcaption className={styles.credit}>{credit}</figcaption>
      </figure>
    </section>
  )
}
