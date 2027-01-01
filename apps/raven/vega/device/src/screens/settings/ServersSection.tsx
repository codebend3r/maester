import { serverNameFor } from '@raven/core'
import { SETTING_ROWS } from '@raven/ui/settings'

import { FactRow } from '@/components/settings/rows'
import { SettingsGroup } from '@/components/settings/SettingsGroup'
import { RAVEN_SERVER } from '@/server/ravenServer'

const { servers: SERVERS } = SETTING_ROWS

// The one server this app talks to. It adds and switches none, and has no menu to pin libraries in.
export const ServersSection = () => (
  <SettingsGroup heading={SERVERS.heading} scope={null}>
    <FactRow
      hint={serverNameFor(RAVEN_SERVER.origin)}
      label={RAVEN_SERVER.name}
      value={SERVERS.inUse}
    />
  </SettingsGroup>
)
