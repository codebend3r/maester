import { WREN_ICONS } from '@raven/wren'
import { SIZES } from '@/theme/tokens'
import { type Choice, RadioChoices, type RadioChoicesProps } from '@/ui/RadioChoices/RadioChoices'
import { WrenIcon } from '@/ui/WrenIcon/WrenIcon'
import styles from '@/screens/Settings/CheckChoices.module.scss'

const CLASSES = { group: styles.rows, choice: styles.choice, label: styles.row } as const

// A choice's row: its name, and a check on the one picked.
const rowOf = <K extends string | number>({ label }: Choice<K>) => (
  <>
    <span className={styles.name}>{label}</span>
    <span className={styles.check}>
      <WrenIcon name={WREN_ICONS.check} size={SIZES.smallIcon} />
    </span>
  </>
)

// A Settings card's single choice as rows, one under the other, the picked one checked.
export function CheckChoices<K extends string | number>(props: RadioChoicesProps<K>) {
  return <RadioChoices {...props} classes={CLASSES} content={rowOf} />
}
