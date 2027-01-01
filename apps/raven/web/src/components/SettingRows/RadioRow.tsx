import { KEYS } from '@raven/core'
import { type KeyboardEvent, type ReactNode, useId } from 'react'

type RadioChoice<Key extends string | number> = {
  key: Key
  // What the choice is called aloud, and drawn as when it has no `content`.
  label: string
  content?: ReactNode
}

type RadioRowProps<Key extends string | number> = {
  label: string
  // The id of the line that says what the row sets.
  describedBy?: string
  isDisabled?: boolean
  choices: readonly RadioChoice<Key>[]
  selected: Key
  onSelect: (key: Key) => void
  // Escape, where the popover the row sits in closes on it; left out, the key goes on up.
  onEscape?: () => void
  // The row, each choice, and the radio itself, which the choice is drawn over.
  classes: { group: string; choice: string; radio: string }
}

/**
 * A row of choices of which one is picked, each a radio button under what it draws. They are
 * the browser's own, so only the picked one is in the tab order and the arrow keys move
 * between them, picking as they go.
 */
export const RadioRow = <Key extends string | number>({
  label,
  describedBy,
  isDisabled = false,
  choices,
  selected,
  onSelect,
  onEscape,
  classes,
}: RadioRowProps<Key>) => {
  const name = useId()

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== KEYS.escape || onEscape === undefined) return
    event.preventDefault()
    onEscape()
  }

  return (
    <fieldset
      aria-label={label}
      aria-describedby={describedBy}
      disabled={isDisabled}
      className={classes.group}
    >
      {choices.map((choice) => (
        <label key={choice.key} className={classes.choice}>
          <input
            type="radio"
            name={name}
            className={classes.radio}
            aria-label={choice.label}
            checked={choice.key === selected}
            onChange={() => onSelect(choice.key)}
            onKeyDown={onKeyDown}
          />
          {choice.content ?? choice.label}
        </label>
      ))}
    </fieldset>
  )
}
