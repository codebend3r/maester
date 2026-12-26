import { type ReactNode, useId } from 'react'
import styles from '@/downloads/DownloadsPage/LabelledSelect.module.scss'

type SelectOption = { value: string; label: string }

type LabelledSelectProps = {
  label: string
  value: string
  options: readonly SelectOption[]
  onChoose: (value: string) => void
  // Anything beside the choice, as a sort's direction.
  children?: ReactNode
}

// A choice from a menu, with its name muted before it.
export const LabelledSelect = ({
  label,
  value,
  options,
  onChoose,
  children,
}: LabelledSelectProps) => {
  const id = useId()
  return (
    <div className={styles.bar}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <select
        id={id}
        className={styles.select}
        value={value}
        onChange={(event) => onChoose(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {children}
    </div>
  )
}
