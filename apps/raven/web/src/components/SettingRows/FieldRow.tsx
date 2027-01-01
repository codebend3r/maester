import type { ComponentPropsWithRef, ReactNode } from 'react'
import { ROW_FOLDS, SettingRow, useRowIds } from '@/components/SettingRows/SettingRow'
import styles from '@/components/SettingRows/SettingRows.module.scss'

type FieldRowProps = Omit<
  ComponentPropsWithRef<'input'>,
  'className' | 'onChange' | 'children' | 'aria-labelledby' | 'aria-describedby'
> & {
  label: string
  hint?: ReactNode
  // The id of why what is typed will not do, read with the field while it shows.
  problemId?: string
  onType: (typed: string) => void
  // What sends the field, as its Save.
  children?: ReactNode
}

// A setting that is typed, with the button that sends it where it has one of its own.
export const FieldRow = ({ label, hint, problemId, onType, children, ...input }: FieldRowProps) => {
  const ids = useRowIds()
  const describedBy = [hint === undefined ? null : ids.hint, problemId ?? null].filter(
    (id) => id !== null,
  )
  return (
    <SettingRow label={label} hint={hint} ids={ids} fold={ROW_FOLDS.control}>
      <div className={styles.field}>
        <input
          {...input}
          className={styles.input}
          aria-labelledby={ids.label}
          aria-describedby={describedBy.length === 0 ? undefined : describedBy.join(' ')}
          onChange={(event) => onType(event.target.value)}
        />
        {children}
      </div>
    </SettingRow>
  )
}
