import { describe, expect, it } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { MAC_ENTITLEMENTS, macInfoFor } from '@/macSigning'

describe('MAC_ENTITLEMENTS', () => {
  it("grants Electron's JIT and the camera, and nothing more", async () => {
    const plist = await readFile(MAC_ENTITLEMENTS, 'utf8')
    const keys = Array.from(plist.matchAll(/<key>([^<]+)<\/key>/g), (match) => match[1])
    expect(keys).toEqual(['com.apple.security.cs.allow-jit', 'com.apple.security.device.camera'])
  })
})

describe('macInfoFor', () => {
  it('says what the camera is for, in the app’s name', () => {
    expect(macInfoFor({ appName: 'Wren' }).NSCameraUsageDescription).toStartWith(
      'Wren uses the camera',
    )
  })
})
