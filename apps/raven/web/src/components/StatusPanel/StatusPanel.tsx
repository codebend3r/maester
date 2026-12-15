import type { ReactNode } from 'react'
import { classNames } from '@raven/ui'
import { STATUS_PANEL_COPY } from '@/components/StatusPanel/copy'
import styles from '@/components/StatusPanel/StatusPanel.module.scss'

// One of the viewer's own marks: the control that sets it, and a caption under it; a `false` control leaves the mark out.
export type StatusMark = { caption: string; control: ReactNode }

type StatusPanelProps = { status: readonly StatusMark[]; className?: string }

/**
 * The viewer's own marks on the title, as a panel beside the scores: each
 * control with its caption under it, which the control's own name already
 * says to a screen reader.
 */
export const StatusPanel = ({ status, className }: StatusPanelProps) => {
  const shown = status.filter(({ control }) => control !== false)
  return (
    shown.length > 0 && (
      <ul className={classNames([styles.panel, className])} aria-label={STATUS_PANEL_COPY.yours}>
        {shown.map(({ caption, control }) => (
          <li key={caption} className={styles.cell}>
            {control}
            <span className={styles.caption} aria-hidden="true">
              {caption}
            </span>
          </li>
        ))}
      </ul>
    )
  )
}
