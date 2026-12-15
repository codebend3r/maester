import { describe, expect, it } from 'bun:test'
import { MAC_ENTITLEMENTS } from '@/macSigning'
import { FUSES, SIGNING_ENV, isPackagedPath, signingFrom } from '@/packaging'

const IDENTITY = 'Developer ID Application: Example (TEAM123456)'

describe('FUSES', () => {
  it('turns off Node entry points and keeps the app to its checked asar', () => {
    expect(FUSES).toEqual({
      RunAsNode: false,
      EnableNodeOptionsEnvironmentVariable: false,
      EnableNodeCliInspectArguments: false,
      EnableEmbeddedAsarIntegrityValidation: true,
      OnlyLoadAppFromAsar: true,
      EnableCookieEncryption: true,
    })
  })
})

describe('signingFrom', () => {
  it('signs ad hoc with no identity, even with a notary profile', () => {
    expect(signingFrom({})).toEqual({})
    expect(signingFrom({ [SIGNING_ENV.identity]: '' })).toEqual({})
    expect(signingFrom({ [SIGNING_ENV.notarizeProfile]: 'notary' })).toEqual({})
  })

  it('signs with the identity alone, with the entitlements the camera needs', () => {
    const signing = signingFrom({ [SIGNING_ENV.identity]: IDENTITY })
    expect(signing).toMatchObject({ osxSign: { identity: IDENTITY } })
    expect(signing.osxNotarize).toBeUndefined()
    expect(signing.osxSign?.optionsForFile() ?? null).toEqual({ entitlements: MAC_ENTITLEMENTS })
  })

  it('signs and notarizes when both are set', () => {
    expect(
      signingFrom({ [SIGNING_ENV.identity]: IDENTITY, [SIGNING_ENV.notarizeProfile]: 'notary' }),
    ).toMatchObject({ osxSign: { identity: IDENTITY }, osxNotarize: { keychainProfile: 'notary' } })
  })
})

describe('isPackagedPath', () => {
  it.each(['', '/package.json', '/dist', '/dist/main/main.js', '/dist/preload/preload.cjs'])(
    'packages %p',
    (file) => {
      expect(isPackagedPath(file)).toBe(true)
    },
  )

  it.each([
    '/node_modules',
    '/node_modules/react/index.js',
    '/src',
    '/src/main/main.ts',
    '/e2e/harness.ts',
    '/out/make',
    '/forge.config.ts',
    '/resources',
    '/distant',
  ])('leaves out %p', (file) => {
    expect(isPackagedPath(file)).toBe(false)
  })
})
