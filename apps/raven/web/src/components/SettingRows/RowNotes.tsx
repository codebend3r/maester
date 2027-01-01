import type { ReactNode } from 'react'
import { ALERT_TONES, Alert } from '@/components/Alert/Alert'
import styles from '@/components/SettingRows/SettingRows.module.scss'
import { Bone, Loading } from '@/components/Skeleton/Skeleton'

type RowProblemProps = { id?: string; children: ReactNode }

// Why the row over it could not be read or saved, announced as it shows.
export const RowProblem = ({ id, children }: RowProblemProps) => (
  <Alert id={id} tone={ALERT_TONES.error} className={styles.rowNote}>
    {children}
  </Alert>
)

type RowSaidProps = { children?: ReactNode }

/**
 * What the row over it just did. Left mounted while it has nothing to say, since a live region
 * is announced when its text changes, not when it appears.
 */
export const RowSaid = ({ children }: RowSaidProps) => (
  <output className={`${styles.rowNote} ${styles.said}`}>{children}</output>
)

type WaitingRowsProps = { label: string; count?: number }

// `count` rows on their way, which a screen reader hears as `label`.
export const WaitingRows = ({ label, count = 2 }: WaitingRowsProps) => (
  <div className={styles.waiting}>
    <Loading label={label}>
      {Array.from({ length: count }, (_, index) => (
        <Bone key={index} shape="heading" />
      ))}
    </Loading>
  </div>
)

type RowBlockProps = { children: ReactNode }

// A part of the card that is no single setting: a gallery, a preview, the equalizer's bands.
export const RowBlock = ({ children }: RowBlockProps) => (
  <div className={styles.block}>{children}</div>
)
