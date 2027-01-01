import { REMOTE_ACCESS_STATES, type RemoteAccessState } from '@raven/core'
import {
  REMOTE_ACCESS_STATUS_COPY,
  SETTING_ROWS,
  SETTING_SCOPES,
  remoteAddressLinesOf,
  remoteLimitLabelOf,
  useServerRemoteAccess,
} from '@raven/ui/settings'

import { QueryRows } from '@/components/settings/QueryRows'
import { FactRow } from '@/components/settings/rows'
import { SettingsGroup } from '@/components/settings/SettingsGroup'
import { VEGA_COPY } from '@/copy'
import { api } from '@/server/server'
import { reachableFactOf } from '@/settings/remoteAccess'

const { remoteStatus: STATUS, remoteConnection: CONNECTION, bandwidth: BANDWIDTH } = SETTING_ROWS

type RemoteAccessRowsProps = { state: RemoteAccessState }

const StatusRows = ({ state }: RemoteAccessRowsProps) => {
  const { home, outside } = remoteAddressLinesOf(state)
  return (
    <>
      <FactRow
        label={REMOTE_ACCESS_STATUS_COPY[REMOTE_ACCESS_STATES.reachable]}
        {...reachableFactOf(state.status)}
      />
      <FactRow label={STATUS.home} value={home} />
      <FactRow label={STATUS.outside} value={outside} />
    </>
  )
}

const ConnectionRows = ({ state: { settings } }: RemoteAccessRowsProps) => (
  <>
    <FactRow
      hint={CONNECTION.enableHint}
      label={CONNECTION.enable}
      value={settings.isEnabled ? VEGA_COPY.marks.on : VEGA_COPY.marks.off}
    />
    <FactRow
      hint={BANDWIDTH.limitHint}
      label={BANDWIDTH.limit}
      value={remoteLimitLabelOf(settings.remoteLimit)}
    />
  </>
)

// Whether the server can be reached from outside, and how. It is all read here: a hostname and its ports want a keyboard.
export const RemoteAccessSection = () => {
  const { state } = useServerRemoteAccess({ api })
  return (
    <>
      <SettingsGroup heading={STATUS.heading} scope={SETTING_SCOPES.everyone}>
        <QueryRows query={state}>
          {state.data !== undefined && <StatusRows state={state.data} />}
        </QueryRows>
      </SettingsGroup>
      {state.data !== undefined && (
        <SettingsGroup
          heading={CONNECTION.heading}
          note={CONNECTION.elsewhere}
          scope={SETTING_SCOPES.everyone}
        >
          <ConnectionRows state={state.data} />
        </SettingsGroup>
      )}
    </>
  )
}
