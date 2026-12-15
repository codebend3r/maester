import { describe, expect, it } from 'bun:test'
import { signingFrom } from '@shared/desktop/build'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { adHocApps, APP_ICON, WINDOWS_ICON } from '@/build/forgeOptions'

describe('adHocApps', () => {
  const outputPaths = ['/o/Raven-darwin-arm64']

  it('signs each packaged app ad hoc on macOS without an identity', () => {
    expect(adHocApps({ platform: 'darwin', signing: {}, outputPaths, appName: 'Raven' })).toEqual([
      '/o/Raven-darwin-arm64/Raven.app',
    ])
  })

  it('signs nothing ad hoc when an identity signs the app', () => {
    expect(
      adHocApps({
        platform: 'darwin',
        signing: signingFrom({ RAVEN_SIGN_IDENTITY: 'Developer ID Application: Someone' }),
        outputPaths,
        appName: 'Raven',
      }),
    ).toEqual([])
  })

  it('signs nothing off macOS', () => {
    expect(adHocApps({ platform: 'linux', signing: {}, outputPaths, appName: 'Raven' })).toEqual([])
    expect(
      adHocApps({
        platform: 'win32',
        signing: {},
        outputPaths: ['/o/Raven-win32-x64'],
        appName: 'Raven',
      }),
    ).toEqual([])
  })
})

describe('APP_ICON', () => {
  const project = join(import.meta.dir, '..', '..')

  it.each(['icns', 'icon', 'ico', 'png'])('is a .%s the app ships with', (extension) => {
    expect(existsSync(join(project, `${APP_ICON}.${extension}`))).toBe(true)
  })
})

describe('WINDOWS_ICON', () => {
  it("is the .ico beside the app icon, which Squirrel's setup exe shows", () => {
    expect(WINDOWS_ICON).toBe(`${APP_ICON}.ico`)
  })
})
