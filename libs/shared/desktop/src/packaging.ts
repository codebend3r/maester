import { MAC_ENTITLEMENTS } from '@/macSigning'

// The packager's paths for what goes in the asar.
const PACKAGED_PATHS = { project: '', manifest: '/package.json', dist: '/dist' } as const

// The Electron fuses every desktop app flips: no Node entry points, and only its checked asar.
export const FUSES = {
  RunAsNode: false,
  EnableNodeOptionsEnvironmentVariable: false,
  EnableNodeCliInspectArguments: false,
  EnableEmbeddedAsarIntegrityValidation: true,
  OnlyLoadAppFromAsar: true,
  EnableCookieEncryption: true,
} as const

// The environment variables a signed build names its Developer ID and notary profile in.
export const SIGNING_ENV = {
  identity: 'RAVEN_SIGN_IDENTITY',
  notarizeProfile: 'RAVEN_NOTARIZE_PROFILE',
} as const

// The environment a build reads, `process.env` or a test's own.
type BuildEnv = Readonly<Record<string, string | undefined>>

// Each file of the app signs with the entitlements a Developer ID build needs, the camera's among them.
type MacSign = { identity: string; optionsForFile: () => { entitlements: string } }

export type Signing = { osxSign?: MacSign; osxNotarize?: { keychainProfile: string } }

const macSignAs = (identity: string): MacSign => ({
  identity,
  optionsForFile: () => ({ entitlements: MAC_ENTITLEMENTS }),
})

/**
 * Developer ID signing and notarization, read from the environment: with no
 * `RAVEN_SIGN_IDENTITY` (a local build, a fork) the app is signed ad hoc, and notarizing
 * needs an identity too.
 */
export const signingFrom = (env: BuildEnv): Signing => {
  const identity = env[SIGNING_ENV.identity] ?? ''
  if (identity === '') return {}
  const keychainProfile = env[SIGNING_ENV.notarizeProfile] ?? ''
  if (keychainProfile === '') return { osxSign: macSignAs(identity) }
  return { osxSign: macSignAs(identity), osxNotarize: { keychainProfile } }
}

/**
 * What goes in the asar, as the packager names paths: relative to the project, with a leading
 * slash, and '' for the project itself. Main (and a preload) are self-contained bundles, so
 * Bun's symlinked node_modules stays out along with the sources.
 */
export const isPackagedPath = (file: string): boolean =>
  file === PACKAGED_PATHS.project ||
  file === PACKAGED_PATHS.manifest ||
  file === PACKAGED_PATHS.dist ||
  file.startsWith(`${PACKAGED_PATHS.dist}/`)
