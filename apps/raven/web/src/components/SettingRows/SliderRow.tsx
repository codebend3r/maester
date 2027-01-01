import type { ReactNode } from 'react'
import { ROW_FOLDS, SettingRow, useRowIds } from '@/components/SettingRows/SettingRow'
import styles from '@/components/SettingRows/SettingRows.module.scss'

type SliderRowProps = {
  label: string
  hint?: ReactNode
  min: number
  max: number
  value: number
  // The value in words, beside the slider and read aloud.
  words: string
  onChange: (value: number) => void
}

// A setting on a scale, one step at a time, its value in words at the end.
export const SliderRow = ({ label, hint, min, max, value, words, onChange }: SliderRowProps) => {
  const ids = useRowIds()
  return (
    <SettingRow label={label} hint={hint} ids={ids} fold={ROW_FOLDS.control}>
      <div className={styles.slider}>
        <input
          type="range"
          className={styles.range}
          min={min}
          max={max}
          step={1}
          value={value}
          aria-labelledby={ids.label}
          aria-describedby={hint === undefined ? undefined : ids.hint}
          aria-valuetext={words}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        {/* The slider's own value text says it to a screen reader. */}
        <span className={styles.sliderValue} aria-hidden="true">
          {words}
        </span>
      </div>
    </SettingRow>
  )
}
