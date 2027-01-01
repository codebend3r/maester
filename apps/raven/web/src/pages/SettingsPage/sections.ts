import {
  SETTINGS_SECTIONS,
  type SettingsSectionGroup,
  type SettingsSectionId,
  isSettingsSection,
  settingsGroupsOf,
} from '@raven/ui/headless'
import { ACCESS_KINDS, useAccessState } from '@/lib/accessState'
import { MANAGEMENT_MODES, useManagement } from '@/lib/management'
import { useDownloadsHostOrNone } from '@/stores/downloadsHost'
import { useServerReach } from '@/stores/serverReach'

type SectionsByOldName = Readonly<Record<string, SettingsSectionId>>

// The tabs Settings had before its sections, by the names a kept link still carries.
const OLD_SETTINGS_TABS: SectionsByOldName = {
  advanced: SETTINGS_SECTIONS.playback,
  host: SETTINGS_SECTIONS.downloads,
}

// The Admin page's tabs, which are Settings' sections now.
const OLD_ADMIN_TABS: SectionsByOldName = {
  playback: SETTINGS_SECTIONS.streaming,
  server: SETTINGS_SECTIONS.library,
  access: SETTINGS_SECTIONS.remoteAccess,
  users: SETTINGS_SECTIONS.users,
}

/**
 * The sections this viewer has here. The server's own are for who may manage it; with accounts
 * off, Users holds the admin lock, so it stays while the lock keeps the rest. Out of the
 * server's reach, what this device keeps for itself and the servers to switch to are left.
 */
export const useSettingsGroups = (): readonly SettingsSectionGroup[] => {
  const access = useAccessState()
  const { mode, canManage } = useManagement()
  const hasDownloads = useDownloadsHostOrNone() !== null
  const isOnline = !useServerReach((state) => state.isOffline)
  const hasAccount = access.kind === ACCESS_KINDS.approved || access.kind === ACCESS_KINDS.disabled
  const isManager = isOnline && canManage
  const shown = {
    [SETTINGS_SECTIONS.account]: isOnline && hasAccount,
    [SETTINGS_SECTIONS.appearance]: true,
    [SETTINGS_SECTIONS.playback]: true,
    [SETTINGS_SECTIONS.subtitles]: true,
    [SETTINGS_SECTIONS.audio]: true,
    [SETTINGS_SECTIONS.downloads]: hasDownloads,
    [SETTINGS_SECTIONS.servers]: true,
    [SETTINGS_SECTIONS.requests]: isOnline,
    [SETTINGS_SECTIONS.about]: true,
    [SETTINGS_SECTIONS.streaming]: isManager,
    [SETTINGS_SECTIONS.library]: isManager,
    [SETTINGS_SECTIONS.remoteAccess]: isManager,
    [SETTINGS_SECTIONS.users]: isManager || (isOnline && mode === MANAGEMENT_MODES.adminLock),
  } as const satisfies Record<SettingsSectionId, boolean>
  return settingsGroupsOf((section) => shown[section])
}

type SectionWasProps = { name: string; names: SectionsByOldName }

// An address can carry any word, so only the table's own names count, never what every object has.
const sectionWas = ({ name, names }: SectionWasProps): SettingsSectionId | null =>
  Object.hasOwn(names, name) ? (names[name] ?? null) : null

// The section an address names, by its name now or the one it had; null for none.
export const sectionNamed = (name: string | null): SettingsSectionId | null => {
  if (name === null) return null
  return isSettingsSection(name) ? name : sectionWas({ name, names: OLD_SETTINGS_TABS })
}

// The section a tab of the Admin page became; its first for none, since the page opened on it.
export const sectionOfAdminTab = (tab: string | null): SettingsSectionId =>
  sectionWas({ name: tab ?? '', names: OLD_ADMIN_TABS }) ?? SETTINGS_SECTIONS.streaming
