import { DISPLAY_CHOICES } from '@raven/core'
import { Button } from '@raven/ui'
import {
  SETTING_CHOICES,
  SETTING_ROWS,
  SETTING_SCOPES,
  useServerActiveWork,
  useServerSettingsSaves,
} from '@raven/ui/headless'
import { choicesFrom } from '@/components/SettingRows/ChoiceRow'
import { QueryRows } from '@/components/SettingRows/QueryRows'
import { RowProblem, WaitingRows } from '@/components/SettingRows/RowNotes'
import { SegmentRow } from '@/components/SettingRows/SegmentRow'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { FactRow, SettingRow } from '@/components/SettingRows/SettingRow'
import { SwitchRow } from '@/components/SettingRows/SwitchRow'
import { api } from '@/lib/api'
import { displaySettingsQuery, librariesQuery, playbackSettingsQuery } from '@/lib/queries'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'

const { titles: TITLES, scans: SCANS } = SETTING_ROWS

const TITLE_CHOICES = choicesFrom({
  values: DISPLAY_CHOICES.titles,
  words: SETTING_CHOICES.titles,
})

// How a title's page names it, and whether episodes are listened to for their intros and credits.
const TitlesGroup = () => {
  const { playback, display, save, saveDisplay } = useServerSettingsSaves({
    api,
    queries: { playbackSettingsQuery, displaySettingsQuery },
  })
  const failure = save.failure ?? saveDisplay.failure
  return (
    <SettingGroup heading={TITLES.heading} scope={SETTING_SCOPES.everyone}>
      <QueryRows query={display} count={1}>
        {({ titles }) => (
          <SegmentRow
            label={TITLES.display}
            hint={TITLES.displayHint}
            choices={TITLE_CHOICES}
            value={titles}
            onChange={(next) => saveDisplay.mutate({ titles: next })}
          />
        )}
      </QueryRows>
      <QueryRows query={playback} count={1}>
        {({ settings }) => (
          <SwitchRow
            label={TITLES.markers}
            hint={TITLES.markersHint}
            isOn={settings.detectMarkers}
            onChange={(isOn) => save.mutate({ detectMarkers: isOn })}
          />
        )}
      </QueryRows>
      {failure && <RowProblem>{SETTINGS_COPY.saveFailed(failure.message)}</RowProblem>}
    </SettingGroup>
  )
}

// The scans running across every library, and the way to stop them all.
const ScansGroup = () => {
  const { state, running, cancel, error } = useServerActiveWork({ api, librariesQuery })
  const isIdle = running.length === 0
  return (
    <SettingGroup heading={SCANS.heading} scope={SETTING_SCOPES.everyone} note={SCANS.note}>
      {state.isPending && <WaitingRows label={SETTINGS_COPY.scans.reading} count={1} />}
      {state.data && (
        <>
          {running.map(({ library, kind }) => (
            <FactRow
              key={`${library.id}-${kind}`}
              label={library.name}
              value={SCANS.working[kind]}
            />
          ))}
          <SettingRow label={SCANS.running} hint={isIdle ? SCANS.none : undefined}>
            <Button disabled={cancel.isPending || isIdle} onClick={() => cancel.mutate()}>
              {SCANS.cancelAll}
            </Button>
          </SettingRow>
        </>
      )}
      {error && <RowProblem>{error.message}</RowProblem>}
    </SettingGroup>
  )
}

// What the server does with its libraries, for everyone.
export const LibrarySection = () => (
  <>
    <TitlesGroup />
    <ScansGroup />
  </>
)
