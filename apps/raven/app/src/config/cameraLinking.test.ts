import { describe, expect, it } from 'bun:test'

import { CAMERA_MODULE, podfileWithoutCamera, settingsWithoutCamera } from '@/config/cameraLinking'

const PODFILE = `target 'Raven' do
  use_expo_modules!

  config = use_native_modules!(config_command)
end
`

const SETTINGS = `plugins {
  id("expo-autolinking-settings")
}
expoAutolinking.useExpoModules()

rootProject.name = 'Raven'
`

describe('podfileWithoutCamera', () => {
  it('leaves the camera out of the TV target, once however often it runs', () => {
    const once = podfileWithoutCamera({ contents: PODFILE })
    expect(once).toContain(`use_expo_modules!(exclude: ['${CAMERA_MODULE}'])`)
    expect(podfileWithoutCamera({ contents: once })).toBe(once)
  })

  it('fails a template that no longer autolinks there', () => {
    expect(() => podfileWithoutCamera({ contents: "target 'Raven' do\nend\n" })).toThrow()
  })
})

describe('settingsWithoutCamera', () => {
  it('excludes the camera before Expo links its modules, once however often it runs', () => {
    const once = settingsWithoutCamera({ contents: SETTINGS })
    expect(once).toContain(
      `expoAutolinking.exclude = ['${CAMERA_MODULE}']\nexpoAutolinking.useExpoModules()`,
    )
    expect(settingsWithoutCamera({ contents: once })).toBe(once)
  })

  it('fails a template that no longer autolinks there', () => {
    expect(() => settingsWithoutCamera({ contents: "rootProject.name = 'Raven'\n" })).toThrow()
  })
})
