import { describe, expect, it } from 'bun:test'
import { DEVICE_APPROVAL_STATES, deviceApprovalStateOf, scannedDeviceCode } from '@/deviceApproval'
import { deviceLinkUrl } from '@/deviceSignIn'

describe('scannedDeviceCode', () => {
  it("reads the code from a TV's QR code, the address the TV builds", () => {
    const scanned = deviceLinkUrl({ webUrl: 'https://raven.example', code: 'BCDFGHJK' })
    expect(scannedDeviceCode(scanned)).toBe('BCDFGHJK')
  })

  it('reads a code on its own, in any case, with or without its dash', () => {
    expect(scannedDeviceCode('bcdf-ghjk')).toBe('BCDFGHJK')
    expect(scannedDeviceCode(' BCDFGHJK ')).toBe('BCDFGHJK')
  })

  it('reads the code past a fragment or other parameters', () => {
    expect(scannedDeviceCode('https://raven.example/link?x=1&code=BCDF-GHJK#top')).toBe('BCDFGHJK')
  })

  it('refuses another page, a stray QR code, a half code and a broken escape', () => {
    expect(scannedDeviceCode('https://raven.example/settings?code=BCDF-GHJK')).toBeNull()
    expect(scannedDeviceCode('https://shop.example/item/42')).toBeNull()
    expect(scannedDeviceCode('https://raven.example/link?code=BCDF')).toBeNull()
    expect(scannedDeviceCode('https://raven.example/link?code=%E0%A4%A')).toBeNull()
    expect(scannedDeviceCode('https://raven.example/link')).toBeNull()
    expect(scannedDeviceCode('AEIOUAEI')).toBeNull()
  })
})

describe('deviceApprovalStateOf', () => {
  const asked = {
    canAsk: true,
    code: 'BCDFGHJK',
    deviceName: undefined,
    isApproved: undefined,
    isFailed: false,
  }

  it('asks for a code until it has a whole one', () => {
    expect(deviceApprovalStateOf({ ...asked, code: null })).toBe(DEVICE_APPROVAL_STATES.enter)
  })

  it('checks while the session or the answer is on its way', () => {
    expect(deviceApprovalStateOf({ ...asked, canAsk: false })).toBe(DEVICE_APPROVAL_STATES.checking)
    expect(deviceApprovalStateOf(asked)).toBe(DEVICE_APPROVAL_STATES.checking)
  })

  it('confirms a waiting code, then says it was approved', () => {
    const named = { ...asked, deviceName: 'Raven on Apple TV' }
    expect(deviceApprovalStateOf(named)).toBe(DEVICE_APPROVAL_STATES.confirm)
    expect(deviceApprovalStateOf({ ...named, isApproved: true })).toBe(
      DEVICE_APPROVAL_STATES.approved,
    )
  })

  it('says a code is not waiting when none is, or when it ran out before the approval', () => {
    expect(deviceApprovalStateOf({ ...asked, deviceName: null })).toBe(
      DEVICE_APPROVAL_STATES.unknown,
    )
    expect(deviceApprovalStateOf({ ...asked, deviceName: 'TV', isApproved: false })).toBe(
      DEVICE_APPROVAL_STATES.unknown,
    )
  })

  it('fails when the database could not be asked', () => {
    expect(deviceApprovalStateOf({ ...asked, isFailed: true })).toBe(DEVICE_APPROVAL_STATES.failed)
  })
})
