import { PLAY_REPEATS, type PlayRepeat } from '@raven/core'
import { PLAY_REPEAT_NAMES } from '@raven/ui/headless'
import { RadioRow } from '@/components/ThemePicker/RadioRow'
import styles from '@/components/RepeatChoice/RepeatChoice.module.scss'

const CHOICES = Object.values(PLAY_REPEATS).map((key) => ({ key, label: PLAY_REPEAT_NAMES[key] }))

const CLASSES = { group: styles.choices, choice: styles.choice, radio: styles.radio } as const

type RepeatChoiceProps = {
  // What repeats: "Repeat this song", "Repeat this album".
  label: string
  repeat: PlayRepeat
  onPick: (repeat: PlayRepeat) => void
}

// Whether a song or an album plays again when it ends: Off, Once or Always, under its name.
export const RepeatChoice = ({ label, repeat, onPick }: RepeatChoiceProps) => (
  <div className={styles.repeat}>
    <p className={styles.label} aria-hidden="true">
      {label}
    </p>
    <RadioRow
      label={label}
      choices={CHOICES}
      selected={repeat}
      onSelect={onPick}
      classes={CLASSES}
    />
  </div>
)
