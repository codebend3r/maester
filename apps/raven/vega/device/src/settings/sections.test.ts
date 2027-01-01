import { describe, expect, it } from 'bun:test'
import { SETTINGS_GROUPS, SETTINGS_SECTIONS } from '@raven/ui/settings'

import { openSectionOf, sectionGroupsFor } from '@/settings/sections'

const S = SETTINGS_SECTIONS

describe('sectionGroupsFor', () => {
  it('gives a member their own sections, and nothing of the server', () => {
    expect(sectionGroupsFor({ isSignedIn: true, isOwner: false })).toEqual([
      {
        group: SETTINGS_GROUPS.you,
        sections: [S.account, S.appearance, S.playback, S.servers, S.requests, S.about],
      },
    ])
  })

  it("adds the server's sections for the owner", () => {
    const groups = sectionGroupsFor({ isSignedIn: true, isOwner: true })
    expect(groups.at(1)).toEqual({
      group: SETTINGS_GROUPS.server,
      sections: [S.streaming, S.library, S.remoteAccess, S.users],
    })
  })

  it('leaves out what is kept on an account while nobody is signed in', () => {
    const [you] = sectionGroupsFor({ isSignedIn: false, isOwner: false })
    expect(you?.sections).toEqual([S.playback, S.servers, S.requests, S.about])
  })
})

describe('openSectionOf', () => {
  const groups = sectionGroupsFor({ isSignedIn: true, isOwner: false })

  it('opens on the first section, then on the one chosen', () => {
    expect(openSectionOf({ groups, section: null })).toBe(S.account)
    expect(openSectionOf({ groups, section: S.requests })).toBe(S.requests)
  })

  it('goes back to the first when the viewer no longer has the one chosen', () => {
    expect(openSectionOf({ groups, section: S.users })).toBe(S.account)
  })
})
