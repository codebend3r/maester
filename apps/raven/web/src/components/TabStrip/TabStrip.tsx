import { Icon, type IconName } from '@raven/ui'
import type { ReactNode, Ref } from 'react'
import { Link } from 'react-router-dom'
import { APP_SHELL_COPY } from '@/components/AppShell/copy'
import { useIsCurrent } from '@/components/AppShell/currentPage'
import { CountedIcon } from '@/components/CountedIcon/CountedIcon'
import styles from '@/components/TabStrip/TabStrip.module.scss'

type TabStripProps = {
  label: string
  children: ReactNode
}

// A phone's tab bar, along the foot of the screen in a shell's side menu's place.
export const TabStrip = ({ label, children }: TabStripProps) => (
  <nav className={styles.tabs} aria-label={label}>
    {children}
  </nav>
)

// A page a tab reaches: where it goes, the pages that mark it, its icon and its name.
export type TabTarget = {
  to: string
  patterns: readonly string[]
  icon: IconName
  label: string
}

type TabProps = TabTarget & {
  // What a screen reader calls it, where its short label alone would not say.
  accessibleName?: string
}

// A tab: its icon over its name, marked as current when the location matches any of its patterns.
export const Tab = ({ to, patterns, icon, label, accessibleName }: TabProps) => {
  const isCurrent = useIsCurrent(patterns)
  return (
    <Link
      to={to}
      className={styles.tab}
      aria-label={accessibleName}
      aria-current={isCurrent ? 'page' : undefined}
    >
      <Icon name={icon} size={22} />
      <span className={styles.label}>{label}</span>
    </Link>
  )
}

type TabButtonProps = {
  icon: IconName
  label: string
  // Marked like the current tab: while what it opens is open, or holds the page open now.
  isMarked: boolean
  isExpanded: boolean
  // A count over its icon, none at 0.
  count: number
  // What the count is of, said after its name.
  note?: string
  onClick: () => void
  ref?: Ref<HTMLButtonElement>
}

// A tab that opens a dialog rather than a page: its icon over its name, marked as a current tab is.
export const TabButton = ({
  icon,
  label,
  isMarked,
  isExpanded,
  count,
  note,
  onClick,
  ref,
}: TabButtonProps) => (
  <button
    ref={ref}
    type="button"
    className={isMarked ? `${styles.tab} ${styles.marked}` : styles.tab}
    aria-haspopup="dialog"
    aria-expanded={isExpanded}
    onClick={onClick}
  >
    <CountedIcon icon={icon} count={count} size={22} />
    <span className={styles.label}>{label}</span>
    {!!note && <span className="visually-hidden">{APP_SHELL_COPY.noteSuffix(note)}</span>}
  </button>
)
