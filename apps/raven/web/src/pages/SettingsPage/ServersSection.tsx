import { ACCESS_KINDS, useAccessState } from '@/lib/accessState'
import { useAccountKeeping } from '@/lib/accountData'
import { PinsGroup } from '@/pages/SettingsPage/PinsGroup'
import { ServersGroup } from '@/pages/SettingsPage/ServersGroup'
import { useServerReach } from '@/stores/serverReach'

/**
 * Where the media comes from, and the libraries pinned from any of the servers. Only an
 * approved, signed-in account keeps pins, and out of the server's reach none can be read.
 */
export const ServersSection = () => {
  const keeping = useAccountKeeping()
  const access = useAccessState()
  const isOffline = useServerReach((state) => state.isOffline)
  return (
    <>
      <ServersGroup />
      {keeping !== null && !isOffline && access.kind === ACCESS_KINDS.approved && (
        <PinsGroup keeping={keeping} isOwner={access.account.isOwner} />
      )}
    </>
  )
}
