import type { IconName } from '@/components/Icon/drawings'

// Every section Settings is made of, the same on every Raven app, by the name its address carries.
export const SETTINGS_SECTIONS = {
  account: 'account',
  appearance: 'appearance',
  playback: 'playback',
  subtitles: 'subtitles',
  audio: 'audio',
  downloads: 'downloads',
  servers: 'servers',
  requests: 'requests',
  about: 'about',
  streaming: 'streaming',
  library: 'library',
  remoteAccess: 'remote-access',
  users: 'users',
} as const

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[keyof typeof SETTINGS_SECTIONS]

export const isSettingsSection = (value: unknown): value is SettingsSectionId =>
  Object.values(SETTINGS_SECTIONS).some((section) => section === value)

// The two groups the sections are listed under: the viewer's own, and the server's, which only who manages it sees.
export const SETTINGS_GROUPS = { you: 'you', server: 'server' } as const

export type SettingsGroupId = (typeof SETTINGS_GROUPS)[keyof typeof SETTINGS_GROUPS]

// Settings' own words: its title, its groups and its sections, in the same words on every app.
export const SETTINGS_NAV_COPY = {
  title: 'Settings',
  groups: {
    [SETTINGS_GROUPS.you]: 'You',
    [SETTINGS_GROUPS.server]: 'This server',
  } as const satisfies Record<SettingsGroupId, string>,
  sections: {
    [SETTINGS_SECTIONS.account]: 'Account',
    [SETTINGS_SECTIONS.appearance]: 'Appearance',
    [SETTINGS_SECTIONS.playback]: 'Playback',
    [SETTINGS_SECTIONS.subtitles]: 'Subtitles',
    [SETTINGS_SECTIONS.audio]: 'Audio',
    [SETTINGS_SECTIONS.downloads]: 'Downloads',
    [SETTINGS_SECTIONS.servers]: 'Servers and libraries',
    [SETTINGS_SECTIONS.requests]: 'Requests',
    [SETTINGS_SECTIONS.about]: 'About',
    [SETTINGS_SECTIONS.streaming]: 'Streaming',
    [SETTINGS_SECTIONS.library]: 'Library',
    [SETTINGS_SECTIONS.remoteAccess]: 'Remote access',
    [SETTINGS_SECTIONS.users]: 'Users',
  } as const satisfies Record<SettingsSectionId, string>,
} as const

// The mark before each section's name in the list.
export const SETTINGS_SECTION_ICONS = {
  [SETTINGS_SECTIONS.account]: 'user',
  [SETTINGS_SECTIONS.appearance]: 'sun',
  [SETTINGS_SECTIONS.playback]: 'playback',
  [SETTINGS_SECTIONS.subtitles]: 'captions',
  [SETTINGS_SECTIONS.audio]: 'headphones',
  [SETTINGS_SECTIONS.downloads]: 'download',
  [SETTINGS_SECTIONS.servers]: 'libraries',
  [SETTINGS_SECTIONS.requests]: 'calendar',
  [SETTINGS_SECTIONS.about]: 'info',
  [SETTINGS_SECTIONS.streaming]: 'convert',
  [SETTINGS_SECTIONS.library]: 'folder',
  [SETTINGS_SECTIONS.remoteAccess]: 'globe',
  [SETTINGS_SECTIONS.users]: 'list',
} as const satisfies Record<SettingsSectionId, IconName>

// The order every app lists its sections in, each group's own.
const SECTION_ORDER = [
  {
    group: SETTINGS_GROUPS.you,
    sections: [
      SETTINGS_SECTIONS.account,
      SETTINGS_SECTIONS.appearance,
      SETTINGS_SECTIONS.playback,
      SETTINGS_SECTIONS.subtitles,
      SETTINGS_SECTIONS.audio,
      SETTINGS_SECTIONS.downloads,
      SETTINGS_SECTIONS.servers,
      SETTINGS_SECTIONS.requests,
      SETTINGS_SECTIONS.about,
    ],
  },
  {
    group: SETTINGS_GROUPS.server,
    sections: [
      SETTINGS_SECTIONS.streaming,
      SETTINGS_SECTIONS.library,
      SETTINGS_SECTIONS.remoteAccess,
      SETTINGS_SECTIONS.users,
    ],
  },
] as const

export type SettingsSectionGroup = {
  group: SettingsGroupId
  sections: readonly SettingsSectionId[]
}

// The groups and sections a viewer has here, in the shared order; a group with no section left is not listed.
export const settingsGroupsOf = (
  isShown: (section: SettingsSectionId) => boolean,
): readonly SettingsSectionGroup[] =>
  SECTION_ORDER.map(({ group, sections }) => ({
    group,
    sections: sections.filter(isShown),
  })).filter(({ sections }) => sections.length > 0)

// Who a group of settings changes things for, said beside its heading.
export const SETTING_SCOPES = {
  device: 'device',
  account: 'account',
  everyone: 'everyone',
} as const

export type SettingScope = (typeof SETTING_SCOPES)[keyof typeof SETTING_SCOPES]

export const SETTING_SCOPE_NAMES = {
  [SETTING_SCOPES.device]: 'This device',
  [SETTING_SCOPES.account]: 'Your account',
  [SETTING_SCOPES.everyone]: 'Everyone',
} as const satisfies Record<SettingScope, string>
