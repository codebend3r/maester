import { useTvLook } from '@/layouts/settingsLook.focus'
import { settingsPartsFor } from '@/layouts/settingsParts'
import { APP_ICONS } from '@/theme/icons'

// The parts Settings shares with a phone, at a TV's size.
export const { SettingsGroup, SettingsWords, SettingsNotice, SettingsProfile } = settingsPartsFor({
  useLook: useTvLook,
  deviceIcon: APP_ICONS.tv,
})
