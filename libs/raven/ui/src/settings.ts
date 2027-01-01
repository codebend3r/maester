/**
 * Settings as every Raven has it: the sections in their order, each setting's words and each
 * choice's, this device's player preferences and what a player does with them, and the owner's
 * saves, with no router or DOM, for a host that installs none of them (Raven on Vega).
 */
export { useUpNextCountdown } from '@/lib/useUpNextCountdown'
export { useSkipIntro } from '@/playback/useSkipIntro'
export { profileQuery } from '@/query/accountQueries'
export { useDateFormat, useDateFormatSetting } from '@/query/useDateFormat'
export { useServerActiveWork } from '@/query/useServerActiveWork'
export { useServerMembers } from '@/query/useServerMembers'
export { useServerRemoteAccess } from '@/query/useServerRemoteAccess'
export { useServerSettingsSaves } from '@/query/useServerSettingsSaves'
export {
  ENCODER_NAMES,
  REACHABILITY_PROBLEM_COPY,
  REMOTE_ACCESS_SHARED_COPY,
  REMOTE_ACCESS_STATUS_COPY,
  USERS_ACTION_COPY,
} from '@/settings/adminCopy'
export { memberGroupsOf, memberStandingOf } from '@/settings/members'
export {
  remoteAddressLinesOf,
  remoteCheckedLineOf,
  remoteLimitLabelOf,
  remoteWarningOf,
} from '@/settings/remoteAccess'
export { HEIGHT_CHOICES, SETTING_CHOICES } from '@/settings/choices'
export type { SettingChoices } from '@/settings/choices'
export { REQUESTS_COPY as SETTINGS_REQUESTS_COPY } from '@/settings/copy'
export { SETTING_ROWS, profileStandingOf } from '@/settings/rows'
export {
  SETTINGS_GROUPS,
  SETTINGS_NAV_COPY,
  SETTINGS_SECTIONS,
  SETTING_SCOPES,
  SETTING_SCOPE_NAMES,
  settingsGroupsOf,
} from '@/settings/sections'
export type { SettingScope, SettingsSectionGroup, SettingsSectionId } from '@/settings/sections'
export { configureStorage } from '@/stores/configureStorage'
export { usePlayerPrefs } from '@/stores/playerPrefs'
