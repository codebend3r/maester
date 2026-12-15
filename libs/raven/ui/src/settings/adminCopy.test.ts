import { describe, expect, it } from 'bun:test'
import { RESET_NOTICES } from '@raven/core'
import {
  LIBRARY_ACTIONS_SHARED_COPY,
  RESET_NOTICE_COPY,
  SERVER_SETTINGS_COPY,
  USERS_ACTION_COPY,
} from '@/settings/adminCopy'
import { PROFILE_SHARED_COPY } from '@/settings/profileCopy'

describe('the shared settings copy', () => {
  it('names the encoder a transcode runs on', () => {
    expect(SERVER_SETTINGS_COPY.encodesWith('VAAPI')).toBe(
      'Transcodes encode with VAAPI right now.',
    )
  })

  it("names the account each of the owner's actions acts on", () => {
    const email = 'ana@example.com'
    expect(USERS_ACTION_COPY.approveFor(email)).toBe('Approve ana@example.com')
    expect(USERS_ACTION_COPY.removeFor(email)).toBe('Remove access for ana@example.com')
    expect(USERS_ACTION_COPY.restoreFor(email)).toBe('Restore access for ana@example.com')
    expect(USERS_ACTION_COPY.resetFor(email)).toBe('Send a password reset email to ana@example.com')
    expect(RESET_NOTICE_COPY[RESET_NOTICES.rateLimited](email)).toStartWith(email)
    expect(RESET_NOTICE_COPY[RESET_NOTICES.unreachable](email)).toContain(email)
  })

  it("words a library action's cancel and failure", () => {
    expect(LIBRARY_ACTIONS_SHARED_COPY.cancel('Full scan')).toBe('Cancel full scan')
    expect(LIBRARY_ACTIONS_SHARED_COPY.couldNot({ verb: 'scan', message: 'offline' })).toBe(
      'Could not scan: offline',
    )
  })

  it('says why a profile could not be saved', () => {
    expect(PROFILE_SHARED_COPY.failed('offline')).toBe('Could not save your profile: offline')
  })
})
