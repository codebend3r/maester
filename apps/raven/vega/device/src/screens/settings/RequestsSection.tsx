import { REQUESTS_COPY, myRequestsOf, requestKeyOf } from '@raven/core'
import { SETTINGS_REQUESTS_COPY, SETTING_ROWS, SETTING_SCOPES } from '@raven/ui/settings'

import { useAccountDateFormat } from '@/account/accountData'
import { QueryRows } from '@/components/settings/QueryRows'
import { LineRow, LinkRow } from '@/components/settings/rows'
import { SettingsGroup } from '@/components/settings/SettingsGroup'
import { useNavigation } from '@/navigation/navigation'
import { useRequests } from '@/queries/queries'
import { requestRowOf } from '@/requests/requestModels'

// The titles the viewer asked for, newest first, each opening its own page, and what is left of today's requests.
export const RequestsSection = () => {
  const open = useNavigation((state) => state.open)
  const requests = useRequests()
  const dateFormat = useAccountDateFormat()
  const mine = myRequestsOf(requests.data)
  return (
    <SettingsGroup
      heading={SETTING_ROWS.requests.heading}
      note={requests.data === undefined ? null : REQUESTS_COPY.request.left(requests.data.budget)}
      scope={SETTING_SCOPES.account}
    >
      <QueryRows query={requests} reading={SETTINGS_REQUESTS_COPY.reading}>
        {mine.length === 0 && <LineRow text={SETTINGS_REQUESTS_COPY.none} />}
        {mine.map((request) => {
          const { opens, ...row } = requestRowOf({ request, dateFormat })
          return <LinkRow key={requestKeyOf(request)} {...row} onPress={() => open(opens)} />
        })}
      </QueryRows>
    </SettingsGroup>
  )
}
