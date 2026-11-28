import { useSuspension } from '@raven/ui/headless'
import { SUSPENSION_COPY } from '@raven/wren'
import { queries } from '@/lib/queries'
import { useAuthSession } from '@/stores/authSession'
import styles from '@/shell/SuspensionBanner/SuspensionBanner.module.scss'

/**
 * The red band across the top of every page while the signed-in account is suspended, as the
 * apps lay theirs over every screen: it says so, with the address the server names to email as a
 * link.
 */
export function SuspensionBanner() {
  const userId = useAuthSession((state) => state.session?.userId ?? null)
  const { isSuspended, contact } = useSuspension({ queries, userId })
  return (
    isSuspended && (
      <aside className={styles.banner} aria-label={SUSPENSION_COPY.label}>
        <p className={styles.notice}>
          {SUSPENSION_COPY.lead} {SUSPENSION_COPY.ask}{' '}
          <a className={styles.contact} href={contact.mailto}>
            {contact.contact}
          </a>{' '}
          {SUSPENSION_COPY.askEnd}
        </p>
      </aside>
    )
  )
}
