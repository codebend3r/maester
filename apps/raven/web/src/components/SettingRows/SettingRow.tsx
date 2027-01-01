import { classNames } from '@raven/ui'
import { type ReactNode, useId } from 'react'
import styles from '@/components/SettingRows/SettingRows.module.scss'

// The ids a row's control is named and described by.
export type RowIds = { label: string; hint: string }

export const useRowIds = (): RowIds => ({ label: useId(), hint: useId() })

type RowWordsProps = { label: ReactNode; hint?: ReactNode; ids?: Partial<RowIds> }

// For a row whose control is not named by its words.
const NO_IDS: Partial<RowIds> = {}

// A row's name, and at most a sentence under it.
export const RowWords = ({ label, hint, ids = NO_IDS }: RowWordsProps) => (
  <span className={styles.words}>
    <span id={ids.label} className={styles.label}>
      {label}
    </span>
    {!!hint && (
      <span id={ids.hint} className={styles.hint}>
        {hint}
      </span>
    )}
  </span>
)

/**
 * What a row does where its words and its control are short of room: the control goes under the
 * words, as a field's does, or the sentence goes under both, as a value's on a button does.
 */
export const ROW_FOLDS = { control: 'control', hint: 'hint' } as const

type RowFold = (typeof ROW_FOLDS)[keyof typeof ROW_FOLDS]

const FOLD_CLASSES = {
  [ROW_FOLDS.control]: styles.stacking,
  [ROW_FOLDS.hint]: styles.picking,
} as const satisfies Record<RowFold, string | undefined>

type SettingRowProps = RowWordsProps & {
  // A mark before the words: a state's icon, a picture.
  mark?: ReactNode
  // What gives way on a narrow screen; left out, the words wrap beside the control.
  fold?: RowFold
  // The control, or a few of them side by side.
  children?: ReactNode
}

// One setting: its words at the left and its control at the right, at the same place in every row.
export const SettingRow = ({ label, hint, ids, mark, fold, children }: SettingRowProps) => (
  <div
    className={classNames([
      styles.row,
      !!mark && styles.marked,
      fold !== undefined && FOLD_CLASSES[fold],
    ])}
  >
    {!!mark && <span className={styles.mark}>{mark}</span>}
    <RowWords label={label} hint={hint} ids={ids} />
    {!!children && <div className={styles.control}>{children}</div>}
  </div>
)

type RowListProps = { label: string; children: ReactNode }

// Rows that are a list of one kind of thing, each in an `li`: servers, pins, requests, accounts.
export const RowList = ({ label, children }: RowListProps) => (
  <ul className={styles.rows} aria-label={label}>
    {children}
  </ul>
)

type FactRowProps = { label: string; hint?: ReactNode; value: ReactNode; isCode?: boolean }

// Something to read and not to change, as a version or an address.
export const FactRow = ({ label, hint, value, isCode = false }: FactRowProps) => (
  <SettingRow label={label} hint={hint} fold={ROW_FOLDS.hint}>
    <span className={classNames([styles.fact, isCode && styles.code])}>{value}</span>
  </SettingRow>
)
