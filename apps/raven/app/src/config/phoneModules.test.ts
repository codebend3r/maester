import { describe, expect, it } from 'bun:test'

import { PHONE_MODULES, podfileForTv, settingsForTv } from '@/config/phoneModules'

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

// The list as both native projects write it.
const EXCLUDED = PHONE_MODULES.map((name) => `'${name}'`).join(', ')

describe('podfileForTv', () => {
  it("leaves the phones' modules out of the TV target, once however often it runs", () => {
    const once = podfileForTv({ contents: PODFILE })
    expect(once).toContain(`use_expo_modules!(exclude: [${EXCLUDED}])`)
    expect(podfileForTv({ contents: once })).toBe(once)
  })

  it('fails a template that no longer autolinks there', () => {
    expect(() => podfileForTv({ contents: "target 'Raven' do\nend\n" })).toThrow()
  })
})

describe('settingsForTv', () => {
  it("excludes the phones' modules before Expo links its own, once however often it runs", () => {
    const once = settingsForTv({ contents: SETTINGS })
    expect(once).toContain(
      `expoAutolinking.exclude = [${EXCLUDED}]\nexpoAutolinking.useExpoModules()`,
    )
    expect(settingsForTv({ contents: once })).toBe(once)
  })

  it('fails a template that no longer autolinks there', () => {
    expect(() => settingsForTv({ contents: "rootProject.name = 'Raven'\n" })).toThrow()
  })
})
