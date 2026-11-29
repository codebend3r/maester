import { type PinList, pinStandingOf } from '@raven/ui/headless'

import { useOwnerId } from '@/account/useOwnerId'
import { SettingsButton, SettingsFact, SettingsLine, SettingsSection } from '@/layouts'
import { usePinList, usePinsAreCustom } from '@/queries/accountPins'
import { type PinnedRow, usePinnedRows } from '@/queries/pinnedLibraries'
import type { AppQueries } from '@/queries/useAppQueries'
import { PINS_COPY } from '@/screens/copy'

type PinRowProps = {
  row: PinnedRow
  above: PinnedRow | undefined
  below: PinnedRow | undefined
  list: PinList
}

/** One pin: its name and server, then Up, Down and Unpin, as the web's row has them. */
const PinRow = ({ row: { menu, pin }, above, below, list }: PinRowProps) => (
  <>
    <SettingsFact label={menu.name} value={menu.serverName ?? ''} />
    <SettingsButton
      isDisabled={above === undefined}
      name={PINS_COPY.moveUp(menu.name)}
      onPress={() => above !== undefined && list.move({ pin, past: above.pin })}
      text={PINS_COPY.up}
    />
    <SettingsButton
      isDisabled={below === undefined}
      name={PINS_COPY.moveDown(menu.name)}
      onPress={() => below !== undefined && list.move({ pin, past: below.pin })}
      text={PINS_COPY.down}
    />
    <SettingsButton
      isDisabled={false}
      name={PINS_COPY.unpinName(menu.name)}
      onPress={() => list.unpin(pin)}
      text={PINS_COPY.unpin}
    />
  </>
)

type PinSettingsProps = { session: AppQueries }

/**
 * The account's pinned libraries in their order, the web's Settings section: each moved up or
 * down past the one shown beside it, or unpinned, and for a member who made the list their own,
 * the way back to the owner's default.
 */
export const PinSettings = ({ session }: PinSettingsProps) => {
  const isOwner = useOwnerId(session) !== null
  const isCustom = usePinsAreCustom()
  const rows = usePinnedRows({ queries: session.queries })
  const list = usePinList()
  return (
    <SettingsSection note={PINS_COPY.help} title={PINS_COPY.heading}>
      <SettingsLine text={pinStandingOf({ isOwner, isCustom })} />
      {rows.length === 0 && <SettingsLine text={PINS_COPY.none} />}
      {rows.map((row, index) => (
        <PinRow
          key={row.menu.key}
          above={rows[index - 1]}
          below={rows[index + 1]}
          list={list}
          row={row}
        />
      ))}
      {!isOwner && isCustom && (
        <SettingsButton
          isDisabled={list.isResetting}
          onPress={list.reset}
          text={list.isResetting ? PINS_COPY.resetting : PINS_COPY.reset}
        />
      )}
      {list.failure !== null && (
        <SettingsLine isAlert text={PINS_COPY.failed(list.failure.message)} />
      )}
    </SettingsSection>
  )
}
