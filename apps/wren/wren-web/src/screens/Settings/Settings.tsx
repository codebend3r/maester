import { SETTINGS_COPY } from '@raven/wren'
import { AboutGroup } from '@/screens/Settings/AboutGroup'
import { AccountCard } from '@/screens/Settings/AccountCard'
import { AppearanceGroup } from '@/screens/Settings/AppearanceGroup'
import { DatesGroup } from '@/screens/Settings/DatesGroup'
import { EqualizerGroup } from '@/screens/Settings/EqualizerGroup'
import { LibraryGroup } from '@/screens/Settings/LibraryGroup'
import { ServerGroup } from '@/screens/Settings/ServerGroup'
import { Page } from '@/shell/Page/Page'
import { PageHeader } from '@/ui/PageHeader/PageHeader'
import styles from '@/screens/Settings/Settings.module.scss'

/**
 * `/settings`: the account and Sign out, how it writes its dates, the server with its address and
 * whether it answers, the music library worn, the appearance, Now Playing's equalizer, and which
 * Wren this is. One column on the narrow layout; two on the wide one, as the apps' tablet sets
 * its groups, with the appearance, the equalizer and About where the apps' downloads stand.
 */
export function Settings() {
  return (
    <Page>
      <PageHeader title={SETTINGS_COPY.title} />
      <div className={styles.columns}>
        <div className={styles.first}>
          <AccountCard />
          <DatesGroup />
          <ServerGroup />
          <LibraryGroup />
        </div>
        <div className={styles.second}>
          <AppearanceGroup />
          <EqualizerGroup />
          <AboutGroup />
        </div>
      </div>
    </Page>
  )
}
