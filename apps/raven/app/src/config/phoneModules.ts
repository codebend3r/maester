// The module that reads a TV's QR code, and the one that opens the device's photos.
export const CAMERA_MODULE = 'expo-camera'
export const PICTURE_MODULE = 'expo-image-picker'

/**
 * What only the phone and tablet builds link: the camera, and what chooses a profile picture and
 * draws it small, with the loader those two share.
 */
export const PHONE_MODULES = [
  CAMERA_MODULE,
  PICTURE_MODULE,
  'expo-image-manipulator',
  'expo-image-loader',
] as const

// The modules as the Podfile's Ruby and `settings.gradle`'s Groovy both write a list.
const EXCLUDED = `[${PHONE_MODULES.map((name) => `'${name}'`).join(', ')}]`

// Where Expo's templates start autolinking: the Podfile's call and `settings.gradle`'s.
const PODFILE_LINKING = 'use_expo_modules!'
const SETTINGS_LINKING = 'expoAutolinking.useExpoModules()'

type WithoutProps = { contents: string }

type LinkingInProps = WithoutProps & { anchor: string }

// Fails a prebuild whose template no longer links where the exclusion goes, rather than link the phones' modules.
const linkingIn = ({ contents, anchor }: LinkingInProps): void => {
  if (!contents.includes(anchor)) throw new Error(`The native project no longer calls ${anchor}.`)
}

/**
 * The Podfile with the phones' modules left out of Expo's autolinking. tvOS would skip those
 * whose podspec names iOS alone, but the TV's project says so rather than leaning on that.
 */
export const podfileForTv = ({ contents }: WithoutProps): string => {
  const excluded = `${PODFILE_LINKING}(exclude: ${EXCLUDED})`
  if (contents.includes(excluded)) return contents
  linkingIn({ contents, anchor: PODFILE_LINKING })
  return contents.replace(PODFILE_LINKING, excluded)
}

/**
 * `settings.gradle` with the phones' modules left out of Expo's autolinking, set on its extension
 * before it links. `package.json`'s `expo.autolinking` cannot do it: it is one list for a phone
 * and a TV.
 */
export const settingsForTv = ({ contents }: WithoutProps): string => {
  const exclusion = `expoAutolinking.exclude = ${EXCLUDED}`
  if (contents.includes(exclusion)) return contents
  linkingIn({ contents, anchor: SETTINGS_LINKING })
  return contents.replace(SETTINGS_LINKING, `${exclusion}\n${SETTINGS_LINKING}`)
}
