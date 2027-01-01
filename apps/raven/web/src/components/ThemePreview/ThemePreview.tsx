import type { ThemeId } from '@raven/core'
import { classNames } from '@raven/ui'
import styles from '@/components/ThemePreview/ThemePreview.module.scss'

type ThemePreviewProps = { theme: ThemeId; className?: string }

/**
 * A theme in miniature, in its own colours: the ground, a poster, a line of
 * title and one of meta, and the bar Play wears.
 */
export const ThemePreview = ({ theme, className }: ThemePreviewProps) => (
  <span className={classNames([styles.preview, className])} data-theme={theme} aria-hidden="true">
    <span className={styles.poster} />
    <span className={styles.title} />
    <span className={styles.meta} />
    <span className={styles.play} />
  </span>
)
