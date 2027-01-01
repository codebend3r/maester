import { PLAYBACK_CHOICES } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import {
  ENCODER_NAMES,
  HEIGHT_CHOICES,
  SETTING_CHOICES,
  SETTING_ROWS,
  SETTING_SCOPES,
  useServerSettingsSaves,
} from '@raven/ui/headless'
import { type ComponentType, useState } from 'react'
import { ChoiceRow, choicesFrom } from '@/components/SettingRows/ChoiceRow'
import { QueryRows } from '@/components/SettingRows/QueryRows'
import { RowProblem, RowSaid } from '@/components/SettingRows/RowNotes'
import { SegmentRow } from '@/components/SettingRows/SegmentRow'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { ROW_FOLDS, SettingRow } from '@/components/SettingRows/SettingRow'
import { SwitchRow } from '@/components/SettingRows/SwitchRow'
import { api } from '@/lib/api'
import { COMMON_COPY } from '@/lib/copy'
import { displaySettingsQuery, playbackSettingsQuery } from '@/lib/queries'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'

const { conversion: ROWS, defaults: DEFAULTS } = SETTING_ROWS

const DIRECT_PLAY = choicesFrom({
  values: PLAYBACK_CHOICES.directPlay,
  words: SETTING_CHOICES.directPlay,
})

const TRANSCODING = choicesFrom({
  values: PLAYBACK_CHOICES.transcoding,
  words: SETTING_CHOICES.transcoding,
})

const MAX_HEIGHT = choicesFrom({ values: HEIGHT_CHOICES, words: SETTING_CHOICES.maxHeight })

const QUALITY = choicesFrom({ values: PLAYBACK_CHOICES.quality, words: SETTING_CHOICES.quality })

const HW_ACCEL = choicesFrom({ values: PLAYBACK_CHOICES.hwAccel, words: SETTING_CHOICES.hwAccel })

type ServerSettingsSaves = ReturnType<typeof useServerSettingsSaves>

type ConversionGroupProps = { saves: ServerSettingsSaves }

// How the server sends and converts video, for everyone. Each choice saves as it is picked.
const ConversionGroup = ({ saves: { playback, save, reset } }: ConversionGroupProps) => {
  const isResetting = reset.isPending
  return (
    <SettingGroup heading={ROWS.heading} scope={SETTING_SCOPES.everyone} note={ROWS.note}>
      <QueryRows query={playback} count={6}>
        {({ settings, effective }) => (
          <>
            <SegmentRow
              label={ROWS.original}
              hint={ROWS.originalHint}
              choices={DIRECT_PLAY}
              value={settings.directPlay}
              isDisabled={isResetting}
              onChange={(directPlay) => save.mutate({ directPlay })}
            />
            <ChoiceRow
              label={ROWS.server}
              hint={ROWS.serverHint}
              choices={TRANSCODING}
              value={settings.transcoding}
              isDisabled={isResetting}
              onChange={(transcoding) => save.mutate({ transcoding })}
            />
            <SegmentRow
              label={ROWS.size}
              choices={MAX_HEIGHT}
              value={settings.maxHeight}
              isDisabled={isResetting}
              onChange={(maxHeight) => save.mutate({ maxHeight })}
            />
            <SegmentRow
              label={ROWS.quality}
              choices={QUALITY}
              value={settings.quality}
              isDisabled={isResetting}
              onChange={(quality) => save.mutate({ quality })}
            />
            <ChoiceRow
              label={ROWS.hardware}
              hint={ROWS.encodesWith(ENCODER_NAMES[effective.encoder])}
              choices={HW_ACCEL}
              value={settings.hwAccel}
              isDisabled={isResetting}
              onChange={(hwAccel) => save.mutate({ hwAccel })}
            />
            <SwitchRow
              label={ROWS.hdr}
              hint={effective.tonemapAvailable ? ROWS.hdrHint : ROWS.hdrUnavailable}
              isOn={settings.tonemap && effective.tonemapAvailable}
              isDisabled={isResetting || !effective.tonemapAvailable}
              onChange={(isOn) => save.mutate({ tonemap: isOn })}
            />
          </>
        )}
      </QueryRows>
      {save.failure && <RowProblem>{SETTINGS_COPY.saveFailed(save.failure.message)}</RowProblem>}
    </SettingGroup>
  )
}

const ASK_STATES = { idle: 'idle', asking: 'asking' } as const

type AskState = (typeof ASK_STATES)[keyof typeof ASK_STATES]

type ResetRowProps = {
  isBusy: boolean
  isAllAtDefaults: boolean
  onReset: () => void
  onAsking: (isAsking: boolean) => void
}

const ResetRow = ({ isBusy, isAllAtDefaults, onAsking }: ResetRowProps) => (
  <SettingRow
    label={DEFAULTS.reset}
    hint={isAllAtDefaults ? DEFAULTS.atDefaults : DEFAULTS.resetHint}
  >
    <Button
      aria-label={DEFAULTS.reset}
      disabled={isBusy || isAllAtDefaults}
      onClick={() => onAsking(true)}
    >
      {DEFAULTS.resetShort}
    </Button>
  </SettingRow>
)

const ResetQuestion = ({ isBusy, onReset, onAsking }: ResetRowProps) => (
  <SettingRow label={SETTINGS_COPY.reset.question} fold={ROW_FOLDS.control}>
    <Button tone={BUTTON_TONES.danger} disabled={isBusy} onClick={onReset}>
      {SETTINGS_COPY.reset.confirm}
    </Button>
    <Button onClick={() => onAsking(false)}>{COMMON_COPY.cancel}</Button>
  </SettingRow>
)

const RESET_VIEWS = {
  [ASK_STATES.idle]: ResetRow,
  [ASK_STATES.asking]: ResetQuestion,
} as const satisfies Record<AskState, ComponentType<ResetRowProps>>

/**
 * How the server streams, for everyone who watches from it, and the way back to the defaults of
 * this section and Library, which asks first.
 */
export const StreamingSection = () => {
  const [isAsking, setAsking] = useState(false)
  const saves = useServerSettingsSaves({
    api,
    queries: { playbackSettingsQuery, displaySettingsQuery },
    onReset: () => setAsking(false),
  })
  const { reset, isBusy, isAllAtDefaults, playback } = saves
  const ResetView = RESET_VIEWS[isAsking ? ASK_STATES.asking : ASK_STATES.idle]
  return (
    <>
      <ConversionGroup saves={saves} />
      {playback.data !== undefined && (
        <SettingGroup heading={DEFAULTS.heading} scope={SETTING_SCOPES.everyone}>
          <ResetView
            isBusy={isBusy}
            isAllAtDefaults={isAllAtDefaults}
            onReset={() => reset.mutate()}
            onAsking={setAsking}
          />
          <RowSaid>{reset.isSuccess && isAllAtDefaults && SETTINGS_COPY.reset.done}</RowSaid>
          {reset.isError && (
            <RowProblem>{SETTINGS_COPY.reset.failed(reset.error.message)}</RowProblem>
          )}
        </SettingGroup>
      )}
    </>
  )
}
