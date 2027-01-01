import {
  type ConfigPlugin,
  createRunOncePlugin,
  withPodfile,
  withSettingsGradle,
} from 'expo/config-plugins'

import { PHONE_MODULES, podfileForTv, settingsForTv } from '../src/config/phoneModules.ts'

/**
 * Expo applies expo-camera's and expo-image-picker's own plugins to every prebuild that installs
 * them, listed or not, and they add the camera, photos and microphone permissions. Marked as run
 * under each module's name, as the plugins mark themselves, they never run for a TV.
 */
const PLUGINS_SPENT = PHONE_MODULES.map((name): ConfigPlugin =>
  createRunOncePlugin((config) => config, name),
)

const withPluginsSpent: ConfigPlugin = (config) =>
  PLUGINS_SPENT.reduce((spent, withSpent) => withSpent(spent), config)

/**
 * Keeps the camera and the photo picker out of the Apple TV's and the Android TV's native
 * projects. The app's one `package.json` lists them for the phones, which read a TV's QR code
 * and choose a profile picture with them, and autolinking has one list for both; a TV has
 * neither, so its prebuild leaves the modules out of the Podfile's and `settings.gradle`'s
 * autolinking and asks for no camera, photos or microphone.
 */
export const withoutTvPhoneModules: ConfigPlugin = (config) =>
  withSettingsGradle(
    withPodfile(withPluginsSpent(config), (mod) => ({
      ...mod,
      modResults: { ...mod.modResults, contents: podfileForTv(mod.modResults) },
    })),
    (mod) => ({
      ...mod,
      modResults: { ...mod.modResults, contents: settingsForTv(mod.modResults) },
    }),
  )
