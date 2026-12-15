import { useId } from 'react'
import type { Account } from '@raven/core'
import { Button, ButtonLink } from '@raven/ui'
import { MEMBER_STATUS_NAMES } from '@raven/ui/headless'
import { APP_PATHS } from '@/lib/appPaths'
import { useSignOut } from '@/lib/useSignOut'
import { Titled } from '@/pages/SettingsPage/Titled'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import styles from '@/pages/SettingsPage/SettingsPage.module.scss'
import accountStyles from '@/pages/SettingsPage/AccountSection.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

type AccountSectionProps = { account: Account }

// Who is signed in, the way to sign a TV in as them, and the way out.
export const AccountSection = ({ account }: AccountSectionProps) => {
  const headingId = useId()
  const end = useSignOut()

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <header className={styles.sectionHead}>
        <h2 id={headingId} className={styles.heading}>
          <Titled icon="check">{COMMON_COPY.account}</Titled>
        </h2>
        <p className={styles.help}>{SETTINGS_COPY.account.help}</p>
      </header>
      <div className={accountStyles.account}>
        <dl className={accountStyles.facts}>
          <dt>{SETTINGS_COPY.account.email}</dt>
          <dd>{account.email}</dd>
          <dt>{SETTINGS_COPY.account.access}</dt>
          <dd>{MEMBER_STATUS_NAMES[account.status]}</dd>
        </dl>
        <div className={accountStyles.actions}>
          <ButtonLink to={APP_PATHS.link} icon="tv">
            {SETTINGS_COPY.account.signInTv}
          </ButtonLink>
          <Button disabled={end.isPending} onClick={() => end.mutate()}>
            {end.isPending ? COMMON_COPY.signingOut : COMMON_COPY.signOut}
          </Button>
        </div>
      </div>
      {end.isError && (
        <Alert tone={ALERT_TONES.error}>
          {SETTINGS_COPY.account.signOutFailed}
          {end.error.message}
        </Alert>
      )}
    </section>
  )
}
