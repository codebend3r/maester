import { SETTING_ROWS } from '@raven/ui/headless'
import Constants from 'expo-constants'

import { SettingsFact, SettingsGroup } from '@/layouts'
import { SETTINGS_COPY } from '@/screens/settings/copy'

// The version this build was made as, which `app.config.ts` takes from `package.json`.
const VERSION = Constants.expoConfig?.version ?? SETTINGS_COPY.unknownVersion

export const AboutSection = () => (
  <SettingsGroup heading={SETTING_ROWS.about.heading} scope={null}>
    <SettingsFact label={SETTING_ROWS.about.version} value={VERSION} />
  </SettingsGroup>
)

export const AboutValue = () => VERSION
