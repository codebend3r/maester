import { PLAYBACK_CHOICES, type PlaybackSettingsState } from '@raven/core'
import {
  ENCODER_NAMES,
  HEIGHT_CHOICES,
  SETTING_CHOICES,
  SETTING_ROWS,
  SETTING_SCOPES,
  useServerSettingsSaves,
} from '@raven/ui/settings'

import { QueryRows } from '@/components/settings/QueryRows'
import { AskRow, ChoiceRow, FailureRow, SwitchRow } from '@/components/settings/rows'
import { SettingsGroup } from '@/components/settings/SettingsGroup'
import { VEGA_COPY } from '@/copy'
import { queries } from '@/queries/queries'
import { api } from '@/server/server'
import { refusalOf } from '@/settings/failure'
import { confirmSheetOf } from '@/settings/sheet'

const { conversion: CONVERSION, defaults: DEFAULTS } = SETTING_ROWS

type Saves = ReturnType<typeof useServerSettingsSaves>

type ConversionRowsProps = {
  state: PlaybackSettingsState
  onChange: Saves['save']['mutate']
}

const ConversionRows = ({ state: { settings, effective }, onChange }: ConversionRowsProps) => (
  <>
    <ChoiceRow
      choices={SETTING_CHOICES.directPlay}
      hint={CONVERSION.originalHint}
      label={CONVERSION.original}
      onChoose={(directPlay) => onChange({ directPlay })}
      value={settings.directPlay}
      values={PLAYBACK_CHOICES.directPlay}
    />
    <ChoiceRow
      choices={SETTING_CHOICES.transcoding}
      hint={CONVERSION.serverHint}
      label={CONVERSION.server}
      onChoose={(transcoding) => onChange({ transcoding })}
      value={settings.transcoding}
      values={PLAYBACK_CHOICES.transcoding}
    />
    <ChoiceRow
      choices={SETTING_CHOICES.maxHeight}
      label={CONVERSION.size}
      onChoose={(maxHeight) => onChange({ maxHeight })}
      value={settings.maxHeight}
      values={HEIGHT_CHOICES}
    />
    <ChoiceRow
      choices={SETTING_CHOICES.quality}
      label={CONVERSION.quality}
      onChoose={(quality) => onChange({ quality })}
      value={settings.quality}
      values={PLAYBACK_CHOICES.quality}
    />
    <ChoiceRow
      choices={SETTING_CHOICES.hwAccel}
      hint={CONVERSION.encodesWith(ENCODER_NAMES[effective.encoder])}
      label={CONVERSION.hardware}
      onChoose={(hwAccel) => onChange({ hwAccel })}
      value={settings.hwAccel}
      values={PLAYBACK_CHOICES.hwAccel}
    />
    <SwitchRow
      hint={effective.tonemapAvailable ? CONVERSION.hdrHint : CONVERSION.hdrUnavailable}
      isDisabled={!effective.tonemapAvailable}
      isOn={settings.tonemap && effective.tonemapAvailable}
      label={CONVERSION.hdr}
      onToggle={(isOn) => onChange({ tonemap: isOn })}
    />
  </>
)

type DefaultsGroupProps = { saves: Saves }

const DefaultsGroup = ({ saves: { reset, isBusy, isAllAtDefaults } }: DefaultsGroupProps) => (
  <SettingsGroup heading={DEFAULTS.heading} scope={SETTING_SCOPES.everyone}>
    <AskRow
      button={DEFAULTS.resetShort}
      hint={isAllAtDefaults ? DEFAULTS.atDefaults : DEFAULTS.resetHint}
      isDisabled={isBusy || isAllAtDefaults}
      label={DEFAULTS.reset}
      sheet={confirmSheetOf({
        title: DEFAULTS.reset,
        note: DEFAULTS.resetHint,
        action: DEFAULTS.resetShort,
        onConfirm: () => reset.mutate(),
      })}
    />
    <FailureRow text={refusalOf({ error: reset.error, say: VEGA_COPY.settings.notReset })} />
  </SettingsGroup>
)

// How the server converts video, for everyone it plays to, and the way back to how it came.
export const StreamingSection = () => {
  const saves = useServerSettingsSaves({ api, queries })
  const { playback, save } = saves
  return (
    <>
      <SettingsGroup
        heading={CONVERSION.heading}
        note={CONVERSION.note}
        scope={SETTING_SCOPES.everyone}
      >
        <QueryRows query={playback}>
          {playback.data !== undefined && (
            <ConversionRows onChange={save.mutate} state={playback.data} />
          )}
          <FailureRow text={refusalOf({ error: save.failure })} />
        </QueryRows>
      </SettingsGroup>
      <DefaultsGroup saves={saves} />
    </>
  )
}
