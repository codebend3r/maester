import { settingsPartsFor } from '@/layouts/settingsParts'
import { useTouchLook } from '@/layouts/settingsLook.touch'
import { APP_ICONS } from '@/theme/icons'

// The parts Settings shares with a TV, at a phone's or a tablet's size.
export const { SettingsGroup, SettingsWords, SettingsNotice, SettingsProfile } = settingsPartsFor({
  useLook: useTouchLook,
  deviceIcon: APP_ICONS.monitor,
})
