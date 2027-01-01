import { SETTINGS_SECTIONS } from '@raven/ui/headless'
import { Navigate } from 'react-router-dom'
import { useAdminLock } from '@/lib/adminLock'
import { SETTINGS_SECTION_PARAM, settingsSectionPath } from '@/lib/appPaths'
import { MANAGEMENT_MODES, useManagement } from '@/lib/management'
import { useAddressValue } from '@/lib/useAddressValue'
import { sectionOfAdminTab } from '@/pages/SettingsPage/sections'

/**
 * The Admin page's address, which sign-up emails and old links open: the section of Settings
 * its tab became, or the admin lock while it is on. It waits for a lock still being read,
 * which reads as on until then.
 */
export const AdminRedirect = () => {
  const [tab] = useAddressValue(SETTINGS_SECTION_PARAM)
  const lock = useAdminLock()
  const { mode, canManage } = useManagement()
  const isLockMode = mode === MANAGEMENT_MODES.adminLock
  const isWaiting = isLockMode && lock === undefined
  const section = isLockMode && !canManage ? SETTINGS_SECTIONS.users : sectionOfAdminTab(tab)
  return !isWaiting && <Navigate to={settingsSectionPath(section)} replace />
}
