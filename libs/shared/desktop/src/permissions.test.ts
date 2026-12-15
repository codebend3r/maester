import { describe, expect, it } from 'bun:test'
import { PERMISSIONS, isCameraRequest, isPermissionAllowed } from '@/permissions'

describe('isCameraRequest', () => {
  it('takes a request for the camera alone', () => {
    expect(isCameraRequest({ permission: 'media', mediaTypes: ['video'] })).toBe(true)
  })

  it('refuses the microphone, a request naming nothing, and other permissions', () => {
    expect(isCameraRequest({ permission: 'media', mediaTypes: ['video', 'audio'] })).toBe(false)
    expect(isCameraRequest({ permission: 'media', mediaTypes: ['audio'] })).toBe(false)
    expect(isCameraRequest({ permission: 'media', mediaTypes: [] })).toBe(false)
    expect(isCameraRequest({ permission: 'geolocation', mediaTypes: ['video'] })).toBe(false)
  })
})

describe('isPermissionAllowed', () => {
  it("allows fullscreen, the web app's clipboard writes and the camera alone, and nothing else", () => {
    expect(isPermissionAllowed({ permission: PERMISSIONS.fullscreen })).toBe(true)
    expect(isPermissionAllowed({ permission: PERMISSIONS.clipboardWrite })).toBe(true)
    expect(PERMISSIONS.clipboardWrite).toBe('clipboard-sanitized-write')
    expect(isPermissionAllowed({ permission: 'media', mediaTypes: ['video'] })).toBe(true)
    expect(isPermissionAllowed({ permission: 'media', mediaTypes: ['video', 'audio'] })).toBe(false)
    expect(isPermissionAllowed({ permission: 'media', mediaTypes: ['audio'] })).toBe(false)
    expect(
      ['media', 'notifications', 'clipboard-read', 'openExternal', 'geolocation', ''].map(
        (permission) => isPermissionAllowed({ permission }),
      ),
    ).toEqual([false, false, false, false, false, false])
  })
})
