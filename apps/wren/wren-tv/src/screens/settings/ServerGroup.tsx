import { SETTINGS_COPY, STATUS_COPY } from '@raven/wren'
import { type WrenSession, useMusicLibraries } from '@raven/wren-native'

import { FactRow, SettingsGroup } from '@/screens/settings/parts'

type ServerGroupProps = { session: WrenSession }

/**
 * The server Wren plays from: its name and whether it answers, and its address with its port,
 * both read only. The name is the account's, changed in Wren on a phone or on the web.
 */
export function ServerGroup({ session }: ServerGroupProps) {
  const { name } = session.server
  const { failure } = useMusicLibraries(session)
  const status = failure === null ? STATUS_COPY.connected(name) : STATUS_COPY.unreachable(name)
  return (
    <SettingsGroup heading={SETTINGS_COPY.server} note={SETTINGS_COPY.serverNoteTv}>
      <FactRow label={SETTINGS_COPY.server} value={status} />
      <FactRow label={SETTINGS_COPY.serverAddress} value={session.server.origin} />
    </SettingsGroup>
  )
}
