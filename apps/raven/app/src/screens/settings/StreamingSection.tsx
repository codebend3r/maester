import { PLAYBACK_CHOICES, type PlaybackSettingsState } from '@raven/core'
import {
  ENCODER_NAMES,
  HEIGHT_CHOICES,
  SETTING_CHOICES,
  SETTING_ROWS,
  SETTING_SCOPES,
  useServerSettingsSaves,
} from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'
import { type ComponentType, useState } from 'react'

import {
  SettingsAction,
  SettingsChoice,
  SettingsGroup,
  SettingsNotice,
  SettingsToggle,
} from '@/layouts'
import { SETTINGS_TONES } from '@/layouts/settingsKit'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { heightChooserOf, heightKeyOf, optionsFrom } from '@/screens/settings/options'
import { type OwnerProps, forOwner } from '@/screens/settings/sectionViews'

const { conversion: ROWS, defaults: DEFAULTS } = SETTING_ROWS

const DIRECT_PLAY_OPTIONS = optionsFrom({
  values: PLAYBACK_CHOICES.directPlay,
  words: SETTING_CHOICES.directPlay,
})
const TRANSCODING_OPTIONS = optionsFrom({
  values: PLAYBACK_CHOICES.transcoding,
  words: SETTING_CHOICES.transcoding,
})
const SIZE_OPTIONS = optionsFrom({
  values: HEIGHT_CHOICES,
  words: SETTING_CHOICES.maxHeight,
})
const QUALITY_OPTIONS = optionsFrom({
  values: PLAYBACK_CHOICES.quality,
  words: SETTING_CHOICES.quality,
})
const HARDWARE_OPTIONS = optionsFrom({
  values: PLAYBACK_CHOICES.hwAccel,
  words: SETTING_CHOICES.hwAccel,
})

type ServerSaves = ReturnType<typeof useServerSettingsSaves>

type ConversionRowsProps = {
  state: PlaybackSettingsState
  save: ServerSaves['save']
  isDisabled: boolean
}

const ConversionRows = ({
  state: { settings, effective },
  save,
  isDisabled,
}: ConversionRowsProps) => (
  <>
    <SettingsChoice
      hint={ROWS.originalHint}
      isDisabled={isDisabled}
      label={ROWS.original}
      onChoose={(directPlay) => save.mutate({ directPlay })}
      options={DIRECT_PLAY_OPTIONS}
      value={settings.directPlay}
    />
    <SettingsChoice
      hint={ROWS.serverHint}
      isDisabled={isDisabled}
      label={ROWS.server}
      onChoose={(transcoding) => save.mutate({ transcoding })}
      options={TRANSCODING_OPTIONS}
      value={settings.transcoding}
    />
    <SettingsChoice
      isDisabled={isDisabled}
      label={ROWS.size}
      onChoose={heightChooserOf({ set: (maxHeight) => save.mutate({ maxHeight }) })}
      options={SIZE_OPTIONS}
      value={heightKeyOf(settings.maxHeight)}
    />
    <SettingsChoice
      isDisabled={isDisabled}
      label={ROWS.quality}
      onChoose={(quality) => save.mutate({ quality })}
      options={QUALITY_OPTIONS}
      value={settings.quality}
    />
    <SettingsChoice
      hint={ROWS.encodesWith(ENCODER_NAMES[effective.encoder])}
      isDisabled={isDisabled}
      label={ROWS.hardware}
      onChoose={(hwAccel) => save.mutate({ hwAccel })}
      options={HARDWARE_OPTIONS}
      value={settings.hwAccel}
    />
    <SettingsToggle
      hint={effective.tonemapAvailable ? ROWS.hdrHint : ROWS.hdrUnavailable}
      isDisabled={isDisabled || !effective.tonemapAvailable}
      isOn={settings.tonemap && effective.tonemapAvailable}
      label={ROWS.hdr}
      onToggle={(isOn) => save.mutate({ tonemap: isOn })}
    />
  </>
)

type ConversionGroupProps = { saves: ServerSaves }

// How the server converts for whoever plays from it; each change saves as it is made.
const ConversionGroup = ({ saves: { playback, save, reset } }: ConversionGroupProps) => (
  <SettingsGroup heading={ROWS.heading} note={ROWS.note} scope={SETTING_SCOPES.everyone}>
    {playback.isPending && <SettingsNotice text={SETTINGS_COPY.reading} />}
    {playback.error !== null && <SettingsNotice isAlert text={playback.error.message} />}
    {playback.data !== undefined && (
      <ConversionRows isDisabled={reset.isPending} save={save} state={playback.data} />
    )}
    {save.failure !== null && (
      <SettingsNotice isAlert text={SETTINGS_COPY.saveFailed(save.failure.message)} />
    )}
  </SettingsGroup>
)

const ASK_STATES = { idle: 'idle', asking: 'asking' } as const

type AskState = (typeof ASK_STATES)[keyof typeof ASK_STATES]

type ResetRowsProps = {
  isBusy: boolean
  isAllAtDefaults: boolean
  onReset: () => void
  onAsking: (isAsking: boolean) => void
}

const ResetRow = ({ isBusy, isAllAtDefaults, onAsking }: ResetRowsProps) => (
  <SettingsAction
    button={{
      text: DEFAULTS.resetShort,
      name: DEFAULTS.reset,
      isDisabled: isBusy || isAllAtDefaults,
      onPress: () => onAsking(true),
    }}
    hint={isAllAtDefaults ? DEFAULTS.atDefaults : DEFAULTS.resetHint}
    label={DEFAULTS.reset}
  />
)

const ResetQuestion = ({ isBusy, onReset, onAsking }: ResetRowsProps) => (
  <>
    <SettingsNotice text={SETTINGS_COPY.reset.question} />
    <SettingsAction
      button={{
        text: SETTINGS_COPY.reset.confirm,
        tone: SETTINGS_TONES.danger,
        isDisabled: isBusy,
        onPress: onReset,
      }}
      label={null}
    />
    <SettingsAction
      button={{ text: SETTINGS_COPY.cancel, onPress: () => onAsking(false) }}
      label={null}
    />
  </>
)

const RESET_VIEWS = {
  [ASK_STATES.idle]: ResetRow,
  [ASK_STATES.asking]: ResetQuestion,
} as const satisfies Record<AskState, ComponentType<ResetRowsProps>>

/**
 * How the server streams, for everyone who watches from it, and the way back to the defaults of
 * this section and Library, which asks first. The server is the authority on every change, so a
 * refusal puts it back and says why.
 */
export const StreamingSection = forOwner(({ session: { api, queries } }: OwnerProps) => {
  const [isAsking, setAsking] = useState(false)
  const saves = useServerSettingsSaves({ api, queries, onReset: () => setAsking(false) })
  const { reset, isBusy, isAllAtDefaults, playback } = saves
  const ResetView = RESET_VIEWS[isAsking ? ASK_STATES.asking : ASK_STATES.idle]
  return (
    <>
      <ConversionGroup saves={saves} />
      {playback.data !== undefined && (
        <SettingsGroup heading={DEFAULTS.heading} scope={SETTING_SCOPES.everyone}>
          <ResetView
            isAllAtDefaults={isAllAtDefaults}
            isBusy={isBusy}
            onAsking={setAsking}
            onReset={() => reset.mutate()}
          />
          {reset.isSuccess && isAllAtDefaults && <SettingsNotice text={SETTINGS_COPY.reset.done} />}
          {reset.isError && (
            <SettingsNotice isAlert text={SETTINGS_COPY.reset.failed(reset.error.message)} />
          )}
        </SettingsGroup>
      )}
    </>
  )
})

// The largest size and the quality: "1080p, Medium"; nothing until they are read.
export const StreamingValue = forOwner(({ session: { queries } }: OwnerProps) => {
  const { data } = useQuery(queries.playbackSettingsQuery)
  return (
    data !== undefined &&
    SETTINGS_COPY.summary({
      first: SETTING_CHOICES.maxHeight[data.settings.maxHeight].label,
      second: SETTING_CHOICES.quality[data.settings.quality].label,
    })
  )
})
