import { SETTING_ROWS } from '@raven/ui/settings'

import { version } from '@/../package.json'
import { FactRow } from '@/components/settings/rows'
import { SettingsGroup } from '@/components/settings/SettingsGroup'

const { about: ABOUT } = SETTING_ROWS

// Which Raven this is: the version every app of a release shares.
export const AboutSection = () => (
  <SettingsGroup heading={ABOUT.heading} scope={null}>
    <FactRow label={ABOUT.version} value={version} />
  </SettingsGroup>
)
