import { describe, expect, it } from 'bun:test'
import {
  DEFAULT_REMOTE_ACCESS_SETTINGS,
  REMOTE_ACCESS_STATES,
  REMOTE_LIMITS,
  type RemoteAccessState,
  type StreamQuality,
  formatBitrate,
} from '@raven/core'
import {
  remoteAddressLinesOf,
  remoteCheckedLineOf,
  remoteLimitLabelOf,
  remoteStreamsNoteOf,
} from '@/settings/remoteAccess'

const CHECKED_AT = '2026-11-04T00:00:00.000Z'

const stateOf = (state: Partial<RemoteAccessState>): RemoteAccessState => ({
  settings: DEFAULT_REMOTE_ACCESS_SETTINGS,
  privateAddress: null,
  publicOrigin: null,
  status: { state: REMOTE_ACCESS_STATES.disabled },
  ...state,
})

const PICKS = { medium720: 'medium720' } as const satisfies Partial<
  Record<StreamQuality, StreamQuality>
>

describe('remoteLimitLabelOf', () => {
  it('says Original in words, and a size with its bitrate otherwise', () => {
    expect(remoteLimitLabelOf(REMOTE_LIMITS.original)).toBe('Original (No limit)')
    expect(remoteLimitLabelOf(PICKS.medium720)).toBe(
      `720p HD (Medium), ${formatBitrate(3_000_000)}`,
    )
  })
})

describe('remoteAddressLinesOf', () => {
  it('writes address:port, the address alone with no port, and words with no address', () => {
    const settings = { ...DEFAULT_REMOTE_ACCESS_SETTINGS, publicPort: null, privatePort: null }
    const privateAddress = '10.0.0.2'
    expect(remoteAddressLinesOf(stateOf({ settings, privateAddress }))).toEqual({
      home: '10.0.0.2',
      outside: 'Not known yet',
    })
    expect(
      remoteAddressLinesOf(
        stateOf({
          settings: { ...settings, hostname: 'raven.example.com', publicPort: 8443 },
          privateAddress,
        }),
      ),
    ).toEqual({ home: '10.0.0.2:8443', outside: 'raven.example.com:8443' })
  })
})

describe('remoteCheckedLineOf', () => {
  it('says when a check looked, and nothing before one', () => {
    expect(remoteCheckedLineOf({ state: REMOTE_ACCESS_STATES.disabled })).toBeNull()
    expect(
      remoteCheckedLineOf({
        state: REMOTE_ACCESS_STATES.reachable,
        isClientAddressForwarded: true,
        publicAddress: null,
        resolved: [],
        checkedAt: CHECKED_AT,
      }),
    ).toBe(`Checked at ${new Date(CHECKED_AT).toLocaleTimeString()}.`)
  })
})

describe('remoteStreamsNoteOf', () => {
  it('says how many streams the upload carries at the limit', () => {
    expect(remoteStreamsNoteOf({ remoteLimit: PICKS.medium720, uploadMbps: '30' })).toStartWith(
      `Remote streams are held to ${remoteLimitLabelOf(PICKS.medium720)}; your upload carries `,
    )
  })

  it('says nothing while the upload is blank or not a number', () => {
    expect(remoteStreamsNoteOf({ remoteLimit: PICKS.medium720, uploadMbps: '' })).toBeNull()
    expect(remoteStreamsNoteOf({ remoteLimit: PICKS.medium720, uploadMbps: 'fast' })).toBeNull()
  })
})
