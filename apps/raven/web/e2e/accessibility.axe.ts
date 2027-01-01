import { defineAxeSuite } from '@tooling/web/axe'
import { STUDIO_PATHS } from '@raven/core'
import { SETTINGS_SECTIONS } from '@raven/ui/headless'
import { APP_PATHS, settingsSectionPath } from '@/lib/appPaths'

defineAxeSuite({
  paths: [
    APP_PATHS.home,
    APP_PATHS.libraries,
    APP_PATHS.favourites,
    APP_PATHS.history,
    APP_PATHS.comingSoon,
    APP_PATHS.settings,
    ...Object.values(SETTINGS_SECTIONS).map(settingsSectionPath),
    STUDIO_PATHS.all,
  ],
})
