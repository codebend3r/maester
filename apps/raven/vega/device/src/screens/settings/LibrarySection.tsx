import { DISPLAY_CHOICES } from '@raven/core'
import {
  SETTING_CHOICES,
  SETTING_ROWS,
  SETTING_SCOPES,
  useServerActiveWork,
  useServerSettingsSaves,
} from '@raven/ui/settings'

import { QueryRows } from '@/components/settings/QueryRows'
import {
  ActionRow,
  ChoiceRow,
  FactRow,
  FailureRow,
  LineRow,
  SwitchRow,
} from '@/components/settings/rows'
import { SettingsGroup } from '@/components/settings/SettingsGroup'
import { queries } from '@/queries/queries'
import { api } from '@/server/server'
import { refusalOf } from '@/settings/failure'

const { titles: TITLES, scans: SCANS } = SETTING_ROWS

const TitlesGroup = () => {
  const { playback, display, save, saveDisplay } = useServerSettingsSaves({ api, queries })
  return (
    <SettingsGroup heading={TITLES.heading} scope={SETTING_SCOPES.everyone}>
      <QueryRows query={display}>
        {display.data !== undefined && (
          <ChoiceRow
            choices={SETTING_CHOICES.titles}
            hint={TITLES.displayHint}
            label={TITLES.display}
            onChoose={(titles) => saveDisplay.mutate({ titles })}
            value={display.data.titles}
            values={DISPLAY_CHOICES.titles}
          />
        )}
        <FailureRow text={refusalOf({ error: saveDisplay.failure })} />
      </QueryRows>
      <QueryRows query={playback}>
        {playback.data !== undefined && (
          <SwitchRow
            hint={TITLES.markersHint}
            isOn={playback.data.settings.detectMarkers}
            label={TITLES.markers}
            onToggle={(isOn) => save.mutate({ detectMarkers: isOn })}
          />
        )}
        <FailureRow text={refusalOf({ error: save.failure })} />
      </QueryRows>
    </SettingsGroup>
  )
}

/**
 * The scans and ratings running over the libraries, and the press that stops them all. Its row
 * stays with nothing running, so a scan that ends never takes the remote's place away.
 */
const ScansGroup = () => {
  const { state, running, cancel } = useServerActiveWork({
    api,
    librariesQuery: queries.librariesQuery,
  })
  return (
    <SettingsGroup heading={SCANS.heading} note={SCANS.elsewhere} scope={SETTING_SCOPES.everyone}>
      <QueryRows query={state}>
        {running.map(({ library, kind }) => (
          <FactRow key={`${library.id}:${kind}`} label={library.name} value={SCANS.working[kind]} />
        ))}
        {running.length === 0 && <LineRow text={SCANS.none} />}
        <ActionRow
          button={SCANS.cancelAll}
          isDisabled={running.length === 0 || cancel.isPending}
          label={SCANS.running}
          onPress={() => cancel.mutate()}
        />
        <FailureRow text={refusalOf({ error: cancel.error })} />
      </QueryRows>
    </SettingsGroup>
  )
}

// How every viewer's titles look, what the server looks for in new files, and the work it is doing now.
export const LibrarySection = () => (
  <>
    <TitlesGroup />
    <ScansGroup />
  </>
)
