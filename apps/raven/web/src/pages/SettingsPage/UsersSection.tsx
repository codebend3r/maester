import { ACCESS_KINDS, useAccessState } from '@/lib/accessState'
import { MANAGEMENT_MODES, useManagement } from '@/lib/management'
import { AdminLockGroup } from '@/pages/SettingsPage/AdminLockGroup'
import { MembersGroups } from '@/pages/SettingsPage/MembersGroups'

// Who may use and manage this server: the owner's accounts, or the admin lock while accounts are off.
export const UsersSection = () => {
  const access = useAccessState()
  const { mode } = useManagement()
  const isOwner = access.kind === ACCESS_KINDS.approved && access.account.isOwner
  return (
    <>
      {isOwner && <MembersGroups key={access.account.id} userId={access.account.id} />}
      {mode === MANAGEMENT_MODES.adminLock && <AdminLockGroup />}
    </>
  )
}
