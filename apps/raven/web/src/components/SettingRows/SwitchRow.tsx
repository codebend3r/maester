import type { ReactNode } from 'react'
import { RowWords, useRowIds } from '@/components/SettingRows/SettingRow'
import styles from '@/components/SettingRows/SettingRows.module.scss'

type SwitchRowProps = {
  label: string
  // What it does, in a sentence; read with the switch by a screen reader.
  hint?: ReactNode
  isOn: boolean
  isDisabled?: boolean
  onChange: (isOn: boolean) => void
}

// A setting that is on or off: pressing anywhere on its row turns it.
export const SwitchRow = ({ label, hint, isOn, isDisabled = false, onChange }: SwitchRowProps) => {
  const ids = useRowIds()
  return (
    <label className={`${styles.row} ${styles.pressable}`}>
      <RowWords label={label} hint={hint} ids={ids} />
      <input
        type="checkbox"
        role="switch"
        className={styles.switch}
        checked={isOn}
        aria-checked={isOn}
        disabled={isDisabled}
        aria-labelledby={ids.label}
        aria-describedby={hint === undefined ? undefined : ids.hint}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}
