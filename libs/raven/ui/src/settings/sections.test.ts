import { describe, expect, it } from 'bun:test'
import {
  SETTINGS_GROUPS,
  SETTINGS_NAV_COPY,
  SETTINGS_SECTIONS,
  isSettingsSection,
  settingsGroupsOf,
} from '@/settings/sections'

describe('settingsGroupsOf', () => {
  it('lists every section once, in the one order every app shows', () => {
    const groups = settingsGroupsOf(() => true)
    expect(groups.map(({ group }) => group)).toEqual([SETTINGS_GROUPS.you, SETTINGS_GROUPS.server])
    expect(
      groups.flatMap(({ sections }) => sections.map((id) => SETTINGS_NAV_COPY.sections[id])),
    ).toEqual([
      'Account',
      'Appearance',
      'Playback',
      'Subtitles',
      'Audio',
      'Downloads',
      'Servers and libraries',
      'Requests',
      'About',
      'Streaming',
      'Library',
      'Remote access',
      'Users',
    ])
  })

  it('leaves out a section the viewer does not have, and a group left with none', () => {
    const groups = settingsGroupsOf((section) => section === SETTINGS_SECTIONS.playback)
    expect(groups).toEqual([{ group: SETTINGS_GROUPS.you, sections: [SETTINGS_SECTIONS.playback] }])
  })
})

describe('isSettingsSection', () => {
  it('knows a section by its address and nothing else', () => {
    expect(isSettingsSection(SETTINGS_SECTIONS.remoteAccess)).toBe(true)
    expect(isSettingsSection('advanced')).toBe(false)
    expect(isSettingsSection(null)).toBe(false)
  })
})
