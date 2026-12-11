import { useState } from 'react'
import { BUTTON_TONES, Button, Icon, classNames } from '@raven/ui'
import { LOCKED_LIBRARY_COPY } from '@/components/LockedLibrary/copy'
import styles from '@/components/LockedLibrary/LockedLibrary.module.scss'
import { PinPadDialog } from '@/components/PinPadDialog/PinPadDialog'
import { useIsAway } from '@/lib/servers'

type LockedLibraryProps = {
  available: boolean
  // Places it in its page's grid.
  className?: string
}

/**
 * Stands where a locked library would be, and says nothing of it: not its name, its counts or
 * its tools, only that it is locked. The owner, on a raven with a PIN set, gets Unlock with PIN,
 * and only pressing it asks for the PIN; anyone else is only told it is locked. On another server
 * than the home one the PIN cannot hold, so the owner is told where to unlock instead.
 */
export const LockedLibrary = ({ available, className }: LockedLibraryProps) => {
  const [isAsking, setAsking] = useState(false)
  /**
   * The unlock is a cookie of the server's own origin, which a page talking to another server
   * neither sends nor keeps, so there the owner is pointed to that server's own page.
   */
  const isAway = useIsAway()
  return (
    <section
      className={classNames([styles.locked, className])}
      aria-label={LOCKED_LIBRARY_COPY.locked}
    >
      <span className={styles.icon}>
        <Icon name="lock" size={40} />
      </span>
      <h1 className={styles.message}>{LOCKED_LIBRARY_COPY.isLocked}</h1>
      {available && !isAway && (
        <Button tone={BUTTON_TONES.primary} icon="unlock" onClick={() => setAsking(true)}>
          {LOCKED_LIBRARY_COPY.unlock}
        </Button>
      )}
      {available && isAway && <p className={styles.hint}>{LOCKED_LIBRARY_COPY.unlockAtHome}</p>}
      {isAsking && <PinPadDialog onClose={() => setAsking(false)} />}
    </section>
  )
}
