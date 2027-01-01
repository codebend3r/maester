import { useQuery } from '@tanstack/react-query'
import { BUTTON_TONES, Button } from '@raven/ui'
import {
  PIN_LIST_COPY as COPY,
  type PinList,
  SETTING_ROWS,
  SETTING_SCOPES,
  pinStandingOf,
  pinsCustomQuery,
  usePinList,
} from '@raven/ui/headless'
import { RowProblem, RowSaid } from '@/components/SettingRows/RowNotes'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { RowList, SettingRow } from '@/components/SettingRows/SettingRow'
import { SwitchRow } from '@/components/SettingRows/SwitchRow'
import type { AccountKeeping } from '@/lib/accountData'
import { useAccountPreferences } from '@/lib/accountPreferences'
import { type PinnedLibrary, usePinnedLibraries } from '@/lib/pins'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'

const ROWS = SETTING_ROWS.pins

type PinRowProps = {
  pinned: PinnedLibrary
  above: PinnedLibrary | undefined
  below: PinnedLibrary | undefined
  list: PinList
}

// One pin: its name and server, and Move up, Move down and Unpin.
const PinRow = ({ pinned: { pin, library, serverNote }, above, below, list }: PinRowProps) => {
  const { name } = library
  return (
    <li>
      <SettingRow label={name} hint={serverNote}>
        <Button
          icon="up"
          tone={BUTTON_TONES.ghost}
          aria-label={COPY.moveUp(name)}
          disabled={above === undefined}
          onClick={() => above !== undefined && list.move({ pin, past: above.pin })}
        />
        <Button
          icon="down"
          tone={BUTTON_TONES.ghost}
          aria-label={COPY.moveDown(name)}
          disabled={below === undefined}
          onClick={() => below !== undefined && list.move({ pin, past: below.pin })}
        />
        <Button
          icon="close"
          tone={BUTTON_TONES.ghost}
          aria-label={COPY.unpinName(name)}
          onClick={() => list.unpin(pin)}
        />
      </SettingRow>
    </li>
  )
}

type PinsGroupProps = { keeping: AccountKeeping; isOwner: boolean }

/**
 * The account's pinned libraries in their order, to move, unpin, or put back to the owner's
 * default, and whether each names its server while the account keeps several: the account's
 * choices, so they follow it to every app.
 */
export const PinsGroup = ({ keeping, isOwner }: PinsGroupProps) => {
  const pinned = usePinnedLibraries()
  const isCustom = !!useQuery(pinsCustomQuery(keeping)).data
  const { preferences, change, isBusy, error } = useAccountPreferences({ keeping })
  const list = usePinList({
    ...keeping,
    setPins: (pins) => keeping.client.setPins({ pins }),
    resetPins: () => keeping.client.resetPins(),
  })
  return (
    <SettingGroup
      heading={ROWS.heading}
      scope={SETTING_SCOPES.account}
      note={pinStandingOf({ isOwner, isCustom })}
    >
      {pinned.length === 0 && <RowSaid>{COPY.none}</RowSaid>}
      {pinned.length > 0 && (
        <RowList label={ROWS.heading}>
          {pinned.map((entry, index) => (
            <PinRow
              key={entry.key}
              pinned={entry}
              above={pinned[index - 1]}
              below={pinned[index + 1]}
              list={list}
            />
          ))}
        </RowList>
      )}
      {list.failure !== null && <RowProblem>{COPY.failed(list.failure.message)}</RowProblem>}
      {!isOwner && isCustom && (
        <SettingRow label={SETTINGS_COPY.defaultPins}>
          <Button disabled={list.isResetting} onClick={list.reset}>
            {list.isResetting ? COPY.resetting : COPY.reset}
          </Button>
        </SettingRow>
      )}
      <SwitchRow
        label={ROWS.showServers}
        hint={ROWS.showServersHint}
        isOn={preferences.showPinServers}
        isDisabled={isBusy}
        onChange={(isOn) => change({ showPinServers: isOn })}
      />
      {error !== null && <RowProblem>{SETTINGS_COPY.saveFailed(error.message)}</RowProblem>}
    </SettingGroup>
  )
}
