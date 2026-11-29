import { describe, expect, it } from 'bun:test'
import { isCameraRequest } from '@/permissions'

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
