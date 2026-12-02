import {
  type ConfigPlugin,
  createRunOncePlugin,
  withPodfile,
  withSettingsGradle,
} from 'expo/config-plugins'

import {
  CAMERA_MODULE,
  podfileWithoutCamera,
  settingsWithoutCamera,
} from '../src/config/cameraLinking.ts'

/**
 * Expo applies expo-camera's own plugin to every prebuild that installs the module, listed or
 * not, and it adds the camera and microphone permissions. Marked as run under the module's name,
 * as the plugin marks itself, it never runs for a TV.
 */
const withCameraPluginSpent: ConfigPlugin = createRunOncePlugin((config) => config, CAMERA_MODULE)

/**
 * Keeps expo-camera out of the Apple TV's and the Android TV's native projects. The app's one
 * `package.json` lists it for the phones, which read a TV's QR code with it, and autolinking has
 * one list for both; a TV has no camera, so its prebuild leaves the module out of the Podfile's
 * and `settings.gradle`'s autolinking and asks for no camera or microphone.
 */
export const withoutTvCamera: ConfigPlugin = (config) =>
  withSettingsGradle(
    withPodfile(withCameraPluginSpent(config), (mod) => ({
      ...mod,
      modResults: { ...mod.modResults, contents: podfileWithoutCamera(mod.modResults) },
    })),
    (mod) => ({
      ...mod,
      modResults: { ...mod.modResults, contents: settingsWithoutCamera(mod.modResults) },
    }),
  )
