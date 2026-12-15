import { useServerName } from '@/lib/serverName'
import { StatusChip } from '@/ui/StatusChip/StatusChip'
import { useMusicLibraries } from '@raven/wren-data'
import { wrenClient } from '@/lib/wrenClient'

// The server's chip: its name, and whether it answers, read from its libraries.
export function ServerStatusChip() {
  const { failure } = useMusicLibraries(wrenClient)
  const name = useServerName()
  return <StatusChip isConnected={failure === null} name={name} />
}
