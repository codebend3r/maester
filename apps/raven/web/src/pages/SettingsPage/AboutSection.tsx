import { SETTING_ROWS } from '@raven/ui/headless'
import type { ComponentType } from 'react'
import { LinkRow } from '@/components/SettingRows/LinkRow'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { FactRow } from '@/components/SettingRows/SettingRow'
import { UpdateRows } from '@/desktop/settings/UpdateRows'
import { APP_PATHS } from '@/lib/appPaths'
import { ravenVersion } from '@/lib/version'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import { APP_HOSTS, type AppHostKind, useAppHost } from '@/stores/appHost'

const ROWS = SETTING_ROWS.about

const WebVersion = () => (
  <FactRow label={ROWS.version} value={ravenVersion ?? SETTINGS_COPY.development} />
)

// A browser always has the newest page; Raven on a computer checks for a newer release.
const VERSION_ROWS = {
  [APP_HOSTS.browser]: WebVersion,
  [APP_HOSTS.desktop]: UpdateRows,
} as const satisfies Record<AppHostKind, ComponentType>

// Which Raven this is, and where its keys are listed.
export const AboutSection = () => {
  const VersionRows = VERSION_ROWS[useAppHost().kind]
  return (
    <SettingGroup heading={ROWS.heading}>
      <VersionRows />
      <LinkRow label={ROWS.shortcuts} to={APP_PATHS.shortcuts} />
    </SettingGroup>
  )
}
