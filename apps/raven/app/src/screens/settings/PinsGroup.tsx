import { PIN_LIST_COPY, SETTING_ROWS, SETTING_SCOPES, pinStandingOf } from '@raven/ui/headless'

import { useOwnerId } from '@/account/useOwnerId'
import {
  SettingsAction,
  SettingsGroup,
  SettingsNotice,
  SettingsPins,
  SettingsToggle,
} from '@/layouts'
import type { RowMove } from '@/layouts/sortableKit'
import { usePinList, usePinPlacement, usePinsAreCustom } from '@/queries/accountPins'
import { usePinServersSetting } from '@/queries/accountPreferences'
import { usePinnedRows } from '@/queries/pinnedLibraries'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { type SessionProps, forSession } from '@/screens/settings/sectionViews'

const ROWS = SETTING_ROWS.pins

/**
 * Whether the menus' pinned libraries name their server while the account keeps several: the
 * account's choice, the web's too, so it follows it to every app.
 */
const ServerNamesToggle = () => {
  const { isShown, change, error } = usePinServersSetting()
  return (
    <>
      <SettingsToggle
        hint={ROWS.showServersHint}
        isOn={isShown}
        label={ROWS.showServers}
        onToggle={change}
      />
      {error !== null && <SettingsNotice isAlert text={SETTINGS_COPY.saveFailed(error.message)} />}
    </>
  )
}

/**
 * The account's pinned libraries in their order, each moved or unpinned, and for a member who
 * made the list their own, the way back to the owner's default. Whose list it is stands under it.
 */
export const PinsGroup = forSession(({ session }: SessionProps) => {
  const isOwner = useOwnerId(session) !== null
  const isCustom = usePinsAreCustom()
  const rows = usePinnedRows({ queries: session.queries })
  const list = usePinList()
  const placement = usePinPlacement()
  const failure = placement.failure ?? list.failure
  const pinOf = (key: string | null) => rows.find(({ menu }) => menu.key === key)?.pin ?? null
  const move = ({ key, before }: RowMove) => {
    const pin = pinOf(key)
    if (pin !== null) placement.place({ pin, before: pinOf(before) })
  }
  const unpin = (key: string) => {
    const pin = pinOf(key)
    if (pin !== null) list.unpin(pin)
  }
  return (
    <SettingsGroup
      heading={ROWS.heading}
      note={pinStandingOf({ isOwner, isCustom })}
      scope={SETTING_SCOPES.account}
    >
      {rows.length === 0 && <SettingsNotice text={PIN_LIST_COPY.none} />}
      <SettingsPins
        onMove={move}
        onUnpin={unpin}
        pins={rows.map(({ menu: { key, name, serverName } }) => ({ key, name, serverName }))}
      />
      {!isOwner && isCustom && (
        <SettingsAction
          button={{
            text: list.isResetting ? PIN_LIST_COPY.resetting : PIN_LIST_COPY.reset,
            isDisabled: list.isResetting,
            onPress: list.reset,
          }}
          label={SETTINGS_COPY.defaultPins}
        />
      )}
      {failure !== null && <SettingsNotice isAlert text={PIN_LIST_COPY.failed(failure.message)} />}
      <ServerNamesToggle />
    </SettingsGroup>
  )
})
