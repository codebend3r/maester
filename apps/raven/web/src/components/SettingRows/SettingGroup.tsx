import { Icon, type IconName } from '@raven/ui'
import { SETTING_SCOPES, SETTING_SCOPE_NAMES, type SettingScope } from '@raven/ui/headless'
import { type ReactNode, useId } from 'react'
import styles from '@/components/SettingRows/SettingRows.module.scss'

const SCOPE_ICONS = {
  [SETTING_SCOPES.device]: 'monitor',
  [SETTING_SCOPES.account]: 'user',
  [SETTING_SCOPES.everyone]: 'globe',
} as const satisfies Record<SettingScope, IconName>

type ScopeLineProps = { scope: SettingScope; name: string }

const ScopeLine = ({ scope, name }: ScopeLineProps) => (
  <p className={styles.scope}>
    <Icon name={SCOPE_ICONS[scope]} size={14} />
    {name}
  </p>
)

type SettingGroupProps = {
  heading: string
  // Who the group changes things for, said beside its heading.
  scope?: SettingScope
  // The scope in closer words than its own: "This Mac", "This browser".
  scopeName?: string
  // One line under the card, for what holds for the whole group.
  note?: ReactNode
  children: ReactNode
}

// A few settings that belong together: their heading, whom they are for, and their rows on one card.
export const SettingGroup = ({ heading, scope, scopeName, note, children }: SettingGroupProps) => {
  const headingId = useId()
  return (
    <section className={styles.group} aria-labelledby={headingId}>
      <header className={styles.head}>
        <h3 id={headingId} className={styles.heading}>
          {heading}
        </h3>
        {scope !== undefined && (
          <ScopeLine scope={scope} name={scopeName ?? SETTING_SCOPE_NAMES[scope]} />
        )}
      </header>
      <div className={styles.card}>{children}</div>
      {!!note && <p className={styles.note}>{note}</p>}
    </section>
  )
}
