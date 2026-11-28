import { describe, expect, it } from 'bun:test'

import { CAMERA_SCAN_STATES, cameraScanStateOf } from '@/account/cameraScan'

const ALLOWED = { granted: true, canAskAgain: true }
const REFUSED_FOR_GOOD = { granted: false, canAskAgain: false }
const NOT_YET = { granted: false, canAskAgain: true }

describe('cameraScanStateOf', () => {
  it('starts while the system is read and while its ask is on screen', () => {
    expect(cameraScanStateOf({ permission: null, hasAsked: false, hasFailed: false })).toBe(
      CAMERA_SCAN_STATES.starting,
    )
    expect(cameraScanStateOf({ permission: NOT_YET, hasAsked: false, hasFailed: false })).toBe(
      CAMERA_SCAN_STATES.starting,
    )
  })

  it('scans once the camera is allowed', () => {
    expect(cameraScanStateOf({ permission: ALLOWED, hasAsked: true, hasFailed: false })).toBe(
      CAMERA_SCAN_STATES.scanning,
    )
  })

  it('gives way to typing once the camera is refused, now or for good', () => {
    expect(cameraScanStateOf({ permission: NOT_YET, hasAsked: true, hasFailed: false })).toBe(
      CAMERA_SCAN_STATES.unusable,
    )
    expect(
      cameraScanStateOf({ permission: REFUSED_FOR_GOOD, hasAsked: false, hasFailed: false }),
    ).toBe(CAMERA_SCAN_STATES.unusable)
  })

  it('gives way to typing when an allowed camera does not start', () => {
    expect(cameraScanStateOf({ permission: ALLOWED, hasAsked: true, hasFailed: true })).toBe(
      CAMERA_SCAN_STATES.unusable,
    )
  })
})
