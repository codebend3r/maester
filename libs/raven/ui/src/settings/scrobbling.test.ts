import { describe, expect, it } from 'bun:test'
import { SCROBBLE_STATES, scrobbleStateOf } from '@/settings/scrobbling'

describe('scrobbleStateOf', () => {
  it('counts a service the server has no keys for as not set up, whoever linked it before', () => {
    expect(scrobbleStateOf({ isAvailable: false, username: 'ada_99' })).toBe(
      SCROBBLE_STATES.notSetUp,
    )
  })

  it('tells a linked service from one to link', () => {
    expect(scrobbleStateOf({ isAvailable: true, username: 'ada_99' })).toBe(SCROBBLE_STATES.linked)
    expect(scrobbleStateOf({ isAvailable: true, username: null })).toBe(SCROBBLE_STATES.unlinked)
  })
})
