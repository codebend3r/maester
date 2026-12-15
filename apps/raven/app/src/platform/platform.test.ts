import { describe, expect, it } from 'bun:test'

import {
  APP_PLATFORMS,
  INPUT_KINDS,
  DEVICE_KINDS,
  DEVICE_KIND_TRAITS,
  NAV_KINDS,
  PLATFORM_TRAITS,
  SYSTEMS,
  deviceKindOf,
  platformOf,
} from '@/platform/platform'

// A system React Native runs on that the app is not built for.
const UNBUILT_SYSTEMS = { web: 'web' } as const

describe('platformOf', () => {
  it('tells Apple TV from iPhone and iPad, which all report ios', () => {
    expect(platformOf({ os: SYSTEMS.ios, isTV: true })).toBe(APP_PLATFORMS.tvos)
    expect(platformOf({ os: SYSTEMS.ios, isTV: false })).toBe(APP_PLATFORMS.ios)
  })

  it('tells Android TV from an Android phone, which both report android', () => {
    expect(platformOf({ os: SYSTEMS.android, isTV: true })).toBe(APP_PLATFORMS.androidTv)
    expect(platformOf({ os: SYSTEMS.android, isTV: false })).toBe(APP_PLATFORMS.androidPhone)
  })

  it('refuses a system the app is not built for', () => {
    expect(() => platformOf({ os: UNBUILT_SYSTEMS.web, isTV: false })).toThrow(
      `raven's app is not built for ${UNBUILT_SYSTEMS.web}`,
    )
  })
})

describe('PLATFORM_TRAITS', () => {
  it("drives an Android phone by touch, as an iPhone, over the Android TV's ExoPlayer ways", () => {
    const phone = PLATFORM_TRAITS[APP_PLATFORMS.androidPhone]
    const tv = PLATFORM_TRAITS[APP_PLATFORMS.androidTv]
    expect(phone.input).toBe(INPUT_KINDS.touch)
    expect({ ...phone, input: tv.input }).toEqual(tv)
  })
})

describe('deviceKindOf', () => {
  it('tells an iPad from an iPhone by the idiom, and nothing else by it', () => {
    expect(deviceKindOf({ platform: APP_PLATFORMS.ios, isPad: false })).toBe(DEVICE_KINDS.iphone)
    expect(deviceKindOf({ platform: APP_PLATFORMS.ios, isPad: true })).toBe(DEVICE_KINDS.ipad)
    expect(deviceKindOf({ platform: APP_PLATFORMS.tvos, isPad: true })).toBe(DEVICE_KINDS.tvos)
    expect(deviceKindOf({ platform: APP_PLATFORMS.androidPhone, isPad: false })).toBe(
      DEVICE_KINDS.androidPhone,
    )
  })
})

describe('DEVICE_KIND_TRAITS', () => {
  it('moves by focus on a TV, by the tab bar on a phone and by the side menu on an iPad', () => {
    expect(DEVICE_KIND_TRAITS[DEVICE_KINDS.tvos].nav).toBe(NAV_KINDS.focus)
    expect(DEVICE_KIND_TRAITS[DEVICE_KINDS.androidTv].nav).toBe(NAV_KINDS.focus)
    expect(DEVICE_KIND_TRAITS[DEVICE_KINDS.iphone].nav).toBe(NAV_KINDS.tabs)
    expect(DEVICE_KIND_TRAITS[DEVICE_KINDS.androidPhone].nav).toBe(NAV_KINDS.tabs)
    expect(DEVICE_KIND_TRAITS[DEVICE_KINDS.ipad].nav).toBe(NAV_KINDS.drawer)
  })

  it('renames servers only under the thumb', () => {
    expect(DEVICE_KIND_TRAITS[DEVICE_KINDS.tvos].canRenameServers).toBe(false)
    expect(DEVICE_KIND_TRAITS[DEVICE_KINDS.ipad].canRenameServers).toBe(true)
  })
})
