import { Icon } from '@raven/ui'
import { type ReactNode, useId } from 'react'
import { ROW_FOLDS, SettingRow, useRowIds } from '@/components/SettingRows/SettingRow'
import styles from '@/components/SettingRows/SettingRows.module.scss'
import { useRowMenu } from '@/components/SettingRows/useRowMenu'

// One value a setting takes: its name, and what picking it means.
export type RowChoice<V extends string | number> = { value: V; label: string; hint?: string }

type ChoicesFromProps<V extends string | number> = {
  values: readonly V[]
  words: Record<V, Omit<RowChoice<V>, 'value'>>
}

// The choices for some of a setting's values, in their order, from the words every app shares.
export const choicesFrom = <V extends string | number>({
  values,
  words,
}: ChoicesFromProps<V>): readonly RowChoice<V>[] =>
  values.map((value) => ({ value, ...words[value] }))

type ChoiceRowProps<V extends string | number> = {
  label: string
  hint?: ReactNode
  choices: readonly RowChoice<V>[]
  value: V
  isDisabled?: boolean
  onChange: (value: V) => void
}

/**
 * A setting with several values: the one it has, on a button that opens the rest, each with the
 * sentence that says what it means. Picking one closes the list, as do Escape, Tab and a click
 * elsewhere.
 */
export const ChoiceRow = <V extends string | number>({
  label,
  hint,
  choices,
  value,
  isDisabled = false,
  onChange,
}: ChoiceRowProps<V>) => {
  const ids = useRowIds()
  const id = useId()
  const { isOpen, toggle, close, root, trigger, list, onKeyDown, isAbove } = useRowMenu()
  const chosen = choices.find((choice) => choice.value === value)
  return (
    <SettingRow label={label} hint={hint} ids={ids} fold={ROW_FOLDS.hint}>
      <div ref={root} className={styles.picker}>
        <button
          ref={trigger}
          type="button"
          className={styles.value}
          disabled={isDisabled}
          aria-labelledby={`${ids.label} ${id}-value`}
          aria-describedby={hint === undefined ? undefined : ids.hint}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          aria-controls={`${id}-list`}
          onClick={toggle}
        >
          <span id={`${id}-value`} className={styles.valueText}>
            {chosen?.label ?? ''}
          </span>
          <Icon name="expand" size={16} />
        </button>
        {isOpen && (
          <ul
            ref={list}
            id={`${id}-list`}
            role="menu"
            aria-labelledby={ids.label}
            className={styles.choices}
            data-above={isAbove}
            onKeyDown={onKeyDown}
          >
            {choices.map((choice) => (
              <li key={choice.value} role="none">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={choice.value === value}
                  aria-label={choice.label}
                  aria-describedby={
                    choice.hint === undefined ? undefined : `${id}-hint-${choice.value}`
                  }
                  className={styles.choice}
                  onClick={() => {
                    onChange(choice.value)
                    close({ refocus: true })
                  }}
                >
                  <span className={styles.choiceLabel}>{choice.label}</span>
                  {choice.hint !== undefined && (
                    <span id={`${id}-hint-${choice.value}`} className={styles.choiceHint}>
                      {choice.hint}
                    </span>
                  )}
                  {choice.value === value && (
                    <span className={styles.tick}>
                      <Icon name="check" size={18} />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SettingRow>
  )
}
