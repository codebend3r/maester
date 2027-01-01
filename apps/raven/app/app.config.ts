import { DEFAULT_THEME } from '@raven/core'
import { BUILD_ENV, buildNumberOf, isDevelopmentVariant } from '@raven/native/headless'
import { themeTokens } from '@raven/ui/designTokens'
import type { ConfigContext, ExpoConfig } from 'expo/config'
import { type ConfigPlugin, withAndroidManifest } from 'expo/config-plugins'

import packageJson from '#package'
/**
 * Expo loads this file with its own require hook, which reads no tsconfig
 * `paths`, and Node's resolver adds no `.ts`, so the modules it shares with
 * the app come in by their relative path and extension.
 */
import { APP_SCHEME } from './src/config/linkScheme.ts'
import { CAMERA_MODULE, PICTURE_MODULE } from './src/config/phoneModules.ts'
import { TV_ENV, isTvPrebuild } from './src/config/tvPrebuild.ts'
import { PALETTE_TOKENS } from './src/theme/tokenNames.ts'
import { withAndroidFonts } from './plugins/withAndroidFonts.ts'
import { withTvBannerDensities } from './plugins/withTvBannerDensities.ts'
import { withTvRemoteTests } from './plugins/withTvRemoteTests.ts'
import { withTvTopShelf } from './plugins/withTvTopShelf.ts'
import { withoutTvAudioService } from './plugins/withoutTvAudioService.ts'
import { withoutTvPhoneModules } from './plugins/withoutTvPhoneModules.ts'
import { withUploadSigning } from './plugins/withUploadSigning.ts'

const APP_ID = 'tv.maester.raven'

const buildNumber = buildNumberOf({ runNumber: process.env[BUILD_ENV.runNumber] })
const isDevelopment = isDevelopmentVariant({ variant: process.env[BUILD_ENV.appVariant] })
const isTv = isTvPrebuild({ value: process.env[TV_ENV.tv] })
/**
 * The team a device build is signed under, from `scripts/deploy_tvos.sh` or the shell; a prebuild
 * rewrites `ios/`, and with no team written Xcode asks for one on every regeneration.
 */
const appleTeamId = process.env[BUILD_ENV.appleTeamId]?.trim() ?? ''

const LOCAL_NETWORK_USE = 'raven reaches your raven server on your local network.'

/**
 * What a phone or a tablet asks the camera for, the one use it has: reading the QR code a TV
 * shows, to approve its sign-in. It records nothing, so no microphone is asked for.
 */
const CAMERA_USE = {
  cameraPermission:
    'Raven uses the camera only to read the QR code a TV shows, to sign that TV in.',
  microphonePermission: false,
  recordAudioAndroid: false,
} as const

/**
 * What the photo picker is for: the profile's picture. The system's own picker hands over the
 * one photo chosen, so nothing is asked for; the words are there because Apple wants them of any
 * app that links the photo library. The camera's are `CAMERA_USE`'s, and no microphone is used.
 */
const PICTURE_USE = {
  photosPermission: 'Raven uses your photos only to let you choose your profile picture.',
  cameraPermission: CAMERA_USE.cameraPermission,
  microphonePermission: false,
} as const

// The plugins only a phone's or a tablet's native project takes.
const PHONE_PLUGINS: NonNullable<ExpoConfig['plugins']> = [
  [CAMERA_MODULE, CAMERA_USE],
  [PICTURE_MODULE, PICTURE_USE],
]

// Where `scripts/tv_apple_icons.sh` draws the Apple TV's icon layers and Top Shelf images.
const APPLE_TV_IMAGES = './assets/images/tv_apple'

// The signed out Top Shelf's invitation, which `withTvTopShelf` copies into the extension.
const TOP_SHELF_SIGN_IN = {
  picture: `${APPLE_TV_IMAGES}/top-shelf-sign-in.png`,
  picture2x: `${APPLE_TV_IMAGES}/top-shelf-sign-in-2x.png`,
} as const

// The Siri Remote's UI test target `tvos-e2e/` compiles into.
const REMOTE_TESTS = { target: 'RavenRemoteTests' } as const

type AppleTVIconLayers = { front: string; back: string }

type AppleTVIconLayersProps = { name: string }

// One Apple TV icon size as its two layers: the mark in front, the ground behind.
const appleTVIconLayersOf = ({ name }: AppleTVIconLayersProps): AppleTVIconLayers => ({
  front: `${APPLE_TV_IMAGES}/${name}-front.png`,
  back: `${APPLE_TV_IMAGES}/${name}-back.png`,
})

/**
 * The default theme's ground, from themes.scss through the built tokens the app reads, for what
 * the system draws before raven's first frame: the splash, and the window behind the app. The
 * system cannot know the theme picked, so it is the default's dark, never a white flash.
 */
const launchGround = (): string => {
  const ground = themeTokens[DEFAULT_THEME]?.[PALETTE_TOKENS.ground] ?? null
  if (ground === null) throw new Error(`themes.scss gives ${DEFAULT_THEME} no ground`)
  return ground
}

// Expo's config has no field for it, so the development variant sets it on the manifest.
const withCleartextTraffic: ConfigPlugin = (config) =>
  withAndroidManifest(config, (mod) => {
    const { manifest } = mod.modResults
    const [main, ...rest] = manifest.application ?? []
    const application =
      main === undefined
        ? []
        : [{ ...main, $: { ...main.$, 'android:usesCleartextTraffic': 'true' as const } }, ...rest]
    return { ...mod, modResults: { ...mod.modResults, manifest: { ...manifest, application } } }
  })

export default ({ config }: ConfigContext): ExpoConfig => {
  const ground = launchGround()
  const app: ExpoConfig = {
    ...config,
    // What the home screen and the TV launcher write under the icon.
    name: 'Raven',
    slug: 'raven',
    scheme: APP_SCHEME,
    version: packageJson.version,
    orientation: 'default',
    icon: './assets/images/icon.png',
    ios: {
      bundleIdentifier: APP_ID,
      buildNumber: String(buildNumber),
      ...(appleTeamId === '' ? {} : { appleTeamId }),
      supportsTablet: true,
      // iPadOS keeps a screen's orientation lock only for an app that takes the whole screen: sign-in and the player lie sideways on an iPad.
      requireFullScreen: true,
      infoPlist: {
        NSLocalNetworkUsageDescription: LOCAL_NETWORK_USE,
        // raven's only encryption is the system's HTTPS, which is exempt, so TestFlight never asks.
        ITSAppUsesNonExemptEncryption: false,
        /**
         * Expo's template allows local networking in every build, so the whole dictionary is
         * written here: a LAN server without TLS is for development, and a release keeps ATS.
         */
        NSAppTransportSecurity: {
          NSAllowsArbitraryLoads: false,
          NSAllowsLocalNetworking: isDevelopment,
        },
      },
    },
    android: {
      package: APP_ID,
      versionCode: buildNumber,
      // The mark sits inside the middle two thirds, which every launcher's mask leaves whole.
      adaptiveIcon: {
        foregroundImage: './assets/images/adaptive-icon.png',
        backgroundColor: ground,
      },
      /**
       * The window's own colour, under the app. iOS reads its counterpart only through
       * expo-system-ui; there the splash covers the window until raven draws.
       */
      backgroundColor: ground,
    },
    plugins: [
      'expo-router',
      /**
       * config-tv acts only when EXPO_TV=1, which the TV prebuild scripts set. The banner is the
       * tile the Android TV launcher shows in its apps row: 320 by 180 dp, the mark and the
       * wordmark, drawn by `scripts/tv_banner.sh` at every density (`withTvBannerDensities`).
       * The Apple TV's icon and Top Shelf images are `scripts/tv_apple_icons.sh`'s: the ground
       * behind the mark as two layers, for tvOS's parallax.
       */
      [
        '@react-native-tvos/config-tv',
        {
          androidTVBanner: './assets/images/tv_banner.png',
          appleTVImages: {
            iconSmallLayers: appleTVIconLayersOf({ name: 'icon-small' }),
            iconSmall2xLayers: appleTVIconLayersOf({ name: 'icon-small-2x' }),
            iconLayers: appleTVIconLayersOf({ name: 'icon-large' }),
            topShelf: `${APPLE_TV_IMAGES}/top-shelf.png`,
            topShelf2x: `${APPLE_TV_IMAGES}/top-shelf-2x.png`,
            topShelfWide: `${APPLE_TV_IMAGES}/top-shelf-wide.png`,
            topShelfWide2x: `${APPLE_TV_IMAGES}/top-shelf-wide-2x.png`,
          },
        },
      ],
      /**
       * Picture in Picture needs the audio background mode on iOS, and on an Android phone the
       * activity's `supportsPictureInPicture`, which a TV build leaves out. The player still
       * pauses when the app leaves the screen without it (`playInBackground` off): this is video.
       */
      ['react-native-video', { enableBackgroundAudio: true, enableAndroidPictureInPicture: !isTv }],
      // A TV has no camera and no photos, so only a phone's or a tablet's project asks for them.
      ...(isTv ? [] : PHONE_PLUGINS),
      // Held up by `AppRoot` until the stores are read, so the theme picked is the first frame.
      ['expo-splash-screen', { backgroundColor: ground }],
      /**
       * Apple's fonts, Young Serif and Instrument Sans: a family is the one inside its file.
       * Android's are copied by `withAndroidFonts`, which names a family by its file instead.
       */
      [
        'expo-font',
        {
          ios: {
            fonts: [
              './assets/fonts/YoungSerif.ttf',
              './assets/fonts/InstrumentSans.ttf',
              './assets/fonts/InstrumentSans_bold.ttf',
            ],
          },
        },
      ],
    ],
  }
  /**
   * The Apple TV's remote-driven end to end test and its Top Shelf extension join only the TV's
   * native project, and the Android TV's banner at each density and its manifest without the
   * phone's music service only the TV's; neither TV links the phones' camera or photo picker.
   */
  const withTests = isTv
    ? withoutTvPhoneModules(
        withoutTvAudioService(
          withTvTopShelf(withTvRemoteTests(withTvBannerDensities(app), REMOTE_TESTS), {
            signIn: TOP_SHELF_SIGN_IN,
          }),
        ),
      )
    : app
  const withAndroid = withUploadSigning(withAndroidFonts(withTests))
  return isDevelopment ? withCleartextTraffic(withAndroid) : withAndroid
}
