import type { ReactNode } from 'react'
import type { RowChoice } from '@/components/SettingRows/ChoiceRow'
import { RadioRow } from '@/components/SettingRows/RadioRow'
import { ROW_FOLDS, SettingRow, useRowIds } from '@/components/SettingRows/SettingRow'
import styles from '@/components/SettingRows/SettingRows.module.scss'

const SEGMENT_CLASSES = {
  group: styles.segments,
  choice: styles.segment,
  radio: styles.radio,
} as const

// A choice short enough for a segment, with the dot of colour it stands for where it is one.
type Segment<V extends string | number> = RowChoice<V> & { dot?: string }

type SegmentContentProps = { label: string; dot: string | undefined }

const SegmentContent = ({ label, dot }: SegmentContentProps) => (
  <>
    {dot !== undefined && (
      <span className={styles.dot} style={{ background: dot }} aria-hidden="true" />
    )}
    {label}
  </>
)

type SegmentRowProps<V extends string | number> = {
  label: string
  // What the choice made means, or what the setting does.
  hint?: ReactNode
  choices: readonly Segment<V>[]
  value: V
  isDisabled?: boolean
  onChange: (value: V) => void
}

// A setting with a few short values, all of them in sight, the one it has raised.
export const SegmentRow = <V extends string | number>({
  label,
  hint,
  choices,
  value,
  isDisabled,
  onChange,
}: SegmentRowProps<V>) => {
  const ids = useRowIds()
  return (
    <SettingRow label={label} hint={hint} ids={ids} fold={ROW_FOLDS.control}>
      <RadioRow
        label={label}
        describedBy={hint === undefined ? undefined : ids.hint}
        choices={choices.map((choice) => ({
          key: choice.value,
          label: choice.label,
          content: <SegmentContent label={choice.label} dot={choice.dot} />,
        }))}
        selected={value}
        isDisabled={isDisabled}
        onSelect={onChange}
        classes={SEGMENT_CLASSES}
      />
    </SettingRow>
  )
}
