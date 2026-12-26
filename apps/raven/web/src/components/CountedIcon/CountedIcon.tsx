import { Icon, type IconName, classNames } from '@raven/ui'
import styles from '@/components/CountedIcon/CountedIcon.module.scss'

type CountBadgeProps = { count: number; className?: string }

// A count in a small red round, for the eye only: what wears it says the count in its name. None draws nothing.
export const CountBadge = ({ count, className }: CountBadgeProps) =>
  count > 0 && (
    <span className={classNames([styles.badge, className])} aria-hidden="true">
      {count}
    </span>
  )

type CountedIconProps = { icon: IconName; count: number; size?: number }

// An icon with a count over its top corner.
export const CountedIcon = ({ icon, count, size }: CountedIconProps) => (
  <span className={styles.counted}>
    <Icon name={icon} size={size} />
    <CountBadge count={count} className={styles.corner} />
  </span>
)
