/** The camera module, which only the phone and tablet builds link. */
export const CAMERA_MODULE = 'expo-camera'

/** Where Expo's templates start autolinking: the Podfile's call and `settings.gradle`'s. */
const PODFILE_LINKING = 'use_expo_modules!'
const SETTINGS_LINKING = 'expoAutolinking.useExpoModules()'

type WithoutProps = { contents: string }

type LinkingInProps = WithoutProps & { anchor: string }

/** Fails a prebuild whose template no longer links where the exclusion goes, rather than link the camera. */
const linkingIn = ({ contents, anchor }: LinkingInProps): void => {
  if (!contents.includes(anchor)) throw new Error(`The native project no longer calls ${anchor}.`)
}

/**
 * The Podfile with the camera module left out of Expo's autolinking. tvOS would skip it anyway,
 * since its podspec names iOS alone, but the TV's project says so rather than leaning on that.
 */
export const podfileWithoutCamera = ({ contents }: WithoutProps): string => {
  const excluded = `${PODFILE_LINKING}(exclude: ['${CAMERA_MODULE}'])`
  if (contents.includes(excluded)) return contents
  linkingIn({ contents, anchor: PODFILE_LINKING })
  return contents.replace(PODFILE_LINKING, excluded)
}

/**
 * `settings.gradle` with the camera module left out of Expo's autolinking, set on its extension
 * before it links. `package.json`'s `expo.autolinking` cannot do it: it is one list for a phone
 * and a TV.
 */
export const settingsWithoutCamera = ({ contents }: WithoutProps): string => {
  const exclusion = `expoAutolinking.exclude = ['${CAMERA_MODULE}']`
  if (contents.includes(exclusion)) return contents
  linkingIn({ contents, anchor: SETTINGS_LINKING })
  return contents.replace(SETTINGS_LINKING, `${exclusion}\n${SETTINGS_LINKING}`)
}
