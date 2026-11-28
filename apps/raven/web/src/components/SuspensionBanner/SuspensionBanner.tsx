import { useQuery } from '@tanstack/react-query'
import { SUSPENSION_NOTICE, suspensionContactOf } from '@raven/core'
import { ACCESS_KINDS, useAccessState } from '@/lib/accessState'
import { authConfigQuery } from '@/lib/queries'
import styles from '@/components/SuspensionBanner/SuspensionBanner.module.scss'

/**
 * The red band across the top of every page while the signed-in account is suspended: it says
 * so and the address the server names to ask about it. Nothing else changes for it here; the gate sends a suspended
 * account to wait with the pending ones, and the server serves it nothing.
 */
export const SuspensionBanner = () => {
  const { kind } = useAccessState()
  const { data: config } = useQuery(authConfigQuery)
  const contact = suspensionContactOf({ config })
  return (
    kind === ACCESS_KINDS.suspended && (
      <aside className={styles.banner} aria-label={SUSPENSION_NOTICE.label}>
        <p className={styles.notice}>
          {SUSPENSION_NOTICE.lead} {SUSPENSION_NOTICE.ask}{' '}
          <a className={styles.contact} href={contact.mailto}>
            {contact.contact}
          </a>{' '}
          {SUSPENSION_NOTICE.askEnd}
        </p>
      </aside>
    )
  )
}
