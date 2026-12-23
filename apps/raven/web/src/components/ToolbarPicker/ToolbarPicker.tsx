import { classNames } from '@raven/ui'
import { useId } from 'react'
import styles from '@/components/ToolbarPicker/ToolbarPicker.module.scss'

type ToolbarPickerProps<T extends string> = {
  // Where the toolbar's grid places it.
  className: string | undefined
  label: string
  value: T
  options: readonly T[]
  labels: Readonly<Record<T, string>>
  isOption: (value: string) => value is T
  onPick: (value: T) => void
  // A dot of the choice's own colour before it; a rating source has one.
  dotClassName?: string
  // What a toolbar short of room folds the label with.
  labelClassName?: string | undefined
}

// One of a toolbar's labelled choices: what it is sorted on, a rating sort's source, the grouping or the level.
export const ToolbarPicker = <T extends string>({
  className,
  label,
  value,
  options,
  labels,
  isOption,
  onPick,
  dotClassName,
  labelClassName,
}: ToolbarPickerProps<T>) => {
  const id = useId()
  return (
    <div className={classNames([styles.picker, className])}>
      <label htmlFor={id} className={classNames([styles.label, labelClassName])}>
        {label}
        {dotClassName && <span className={classNames([styles.dot, dotClassName])} />}
      </label>
      <select
        id={id}
        className={styles.select}
        value={value}
        onChange={(event) => isOption(event.target.value) && onPick(event.target.value)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </select>
    </div>
  )
}
