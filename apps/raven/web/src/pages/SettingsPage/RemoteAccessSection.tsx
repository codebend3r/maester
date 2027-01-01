import {
  MAX_UPLOAD_MBPS,
  PORT_RANGE,
  REMOTE_ACCESS_STATES,
  type RemoteAccessChange,
  type RemoteAccessDraft,
  type RemoteAccessSettings,
  type RemoteAccessState,
  type RemoteAccessStatus,
  isRemoteLimit,
  remoteAccessChangeOf,
  remoteAccessDraftOf,
} from '@raven/core'
import { BUTTON_TONES, Button, Icon, type IconName } from '@raven/ui'
import {
  REMOTE_ACCESS_STATUS_COPY,
  SETTING_ROWS,
  SETTING_SCOPES,
  remoteAddressLinesOf,
  remoteCheckedLineOf,
  remoteLimitLabelOf,
  remoteStreamsNoteOf,
  remoteWarningOf,
  useServerRemoteAccess,
} from '@raven/ui/headless'
import { type FormEvent, useState } from 'react'
import { ChoiceRow } from '@/components/SettingRows/ChoiceRow'
import { FieldRow } from '@/components/SettingRows/FieldRow'
import { QueryRows } from '@/components/SettingRows/QueryRows'
import { RowProblem } from '@/components/SettingRows/RowNotes'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { FactRow, SettingRow } from '@/components/SettingRows/SettingRow'
import { SwitchRow } from '@/components/SettingRows/SwitchRow'
import { api } from '@/lib/api'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import styles from '@/pages/SettingsPage/RemoteAccessSection.module.scss'

const COPY = SETTINGS_COPY.remoteAccess
const { remoteStatus: STATUS, remoteConnection: CONNECTION, bandwidth: BANDWIDTH } = SETTING_ROWS

type StatusMark = { icon: IconName; tone: string | undefined }

// The mark before the status: a check once reachable, a warning once not, and plain otherwise.
const STATUS_MARKS = {
  [REMOTE_ACCESS_STATES.disabled]: { icon: 'info', tone: undefined },
  [REMOTE_ACCESS_STATES.unconfigured]: { icon: 'info', tone: undefined },
  [REMOTE_ACCESS_STATES.unchecked]: { icon: 'info', tone: undefined },
  [REMOTE_ACCESS_STATES.reachable]: { icon: 'check', tone: styles.good },
  [REMOTE_ACCESS_STATES.unreachable]: { icon: 'alert', tone: styles.bad },
} as const satisfies Record<RemoteAccessStatus['state'], StatusMark>

const PORT_INPUT = {
  type: 'number',
  inputMode: 'numeric',
  min: PORT_RANGE.min,
  max: PORT_RANGE.max,
  step: 1,
} as const

const UPLOAD_INPUT = {
  type: 'number',
  inputMode: 'decimal',
  min: 0.1,
  max: MAX_UPLOAD_MBPS,
  step: 'any',
} as const

const LIMITS = isRemoteLimit.values.map((value) => ({ value, label: remoteLimitLabelOf(value) }))

type StatusRowsProps = { state: RemoteAccessState; isChecking: boolean; onCheck: () => void }

// Whether the server is reachable from outside, when that was last checked, and its two addresses.
const StatusRows = ({ state, isChecking, onCheck }: StatusRowsProps) => {
  const { status } = state
  const mark = STATUS_MARKS[status.state]
  const warning = remoteWarningOf(status)
  const { home, outside } = remoteAddressLinesOf(state)
  return (
    <>
      <div className={styles.status} aria-live="polite">
        <SettingRow
          mark={
            <span className={mark.tone}>
              <Icon name={mark.icon} size={24} />
            </span>
          }
          label={REMOTE_ACCESS_STATUS_COPY[status.state]}
          hint={isChecking ? COPY.checking : remoteCheckedLineOf(status)}
        >
          <Button disabled={isChecking} onClick={onCheck}>
            {STATUS.checkAgain}
          </Button>
        </SettingRow>
        {warning !== null && <p className={styles.warning}>{warning}</p>}
      </div>
      <FactRow label={STATUS.home} value={home} isCode />
      <FactRow label={STATUS.outside} value={outside} isCode />
    </>
  )
}

type ConnectionFormProps = {
  settings: RemoteAccessSettings
  isSaving: boolean
  onApply: (change: RemoteAccessChange) => void
}

// The connection and its bandwidth as one form: nothing is saved until Apply, which checks again from outside.
const ConnectionForm = ({ settings, isSaving, onApply }: ConnectionFormProps) => {
  const [draft, setDraft] = useState(() => remoteAccessDraftOf(settings))
  const edit = (change: Partial<RemoteAccessDraft>) =>
    setDraft((current) => ({ ...current, ...change }))

  const apply = (event: FormEvent) => {
    event.preventDefault()
    onApply(remoteAccessChangeOf(draft))
  }

  return (
    <form className={styles.form} onSubmit={apply}>
      <SettingGroup heading={CONNECTION.heading} scope={SETTING_SCOPES.everyone}>
        <SwitchRow
          label={CONNECTION.enable}
          hint={CONNECTION.enableHint}
          isOn={draft.isEnabled}
          onChange={(isEnabled) => edit({ isEnabled })}
        />
        <FieldRow
          label={CONNECTION.hostname}
          hint={CONNECTION.hostnameHint}
          value={draft.hostname}
          inputMode="url"
          onType={(hostname) => edit({ hostname })}
        />
        <FieldRow
          {...PORT_INPUT}
          label={CONNECTION.publicPort}
          hint={CONNECTION.publicPortHint}
          value={draft.publicPort}
          onType={(publicPort) => edit({ publicPort })}
        />
        <FieldRow
          {...PORT_INPUT}
          label={CONNECTION.privatePort}
          hint={CONNECTION.privatePortHint}
          value={draft.privatePort}
          placeholder={COPY.privatePortPlaceholder}
          onType={(privatePort) => edit({ privatePort })}
        />
      </SettingGroup>
      <SettingGroup
        heading={BANDWIDTH.heading}
        scope={SETTING_SCOPES.everyone}
        note={remoteStreamsNoteOf(draft)}
      >
        <FieldRow
          {...UPLOAD_INPUT}
          label={BANDWIDTH.upload}
          value={draft.uploadMbps}
          onType={(uploadMbps) => edit({ uploadMbps })}
        />
        <ChoiceRow
          label={BANDWIDTH.limit}
          hint={BANDWIDTH.limitHint}
          choices={LIMITS}
          value={draft.remoteLimit}
          onChange={(remoteLimit) => edit({ remoteLimit })}
        />
        <div className={styles.apply}>
          <Button type="submit" tone={BUTTON_TONES.primary} disabled={isSaving}>
            {BANDWIDTH.apply}
          </Button>
        </div>
      </SettingGroup>
    </form>
  )
}

/**
 * How the server is reached away from home: whether it is, its two addresses, the public
 * hostname and port, and how much of the upload a remote stream may take.
 */
export const RemoteAccessSection = () => {
  const { state, save } = useServerRemoteAccess({ api })
  return (
    <>
      <SettingGroup heading={STATUS.heading} scope={SETTING_SCOPES.everyone}>
        <QueryRows query={state} count={3}>
          {(data) => (
            <StatusRows state={data} isChecking={save.isPending} onCheck={() => save.mutate({})} />
          )}
        </QueryRows>
        {save.error && <RowProblem>{SETTINGS_COPY.saveFailed(save.error.message)}</RowProblem>}
      </SettingGroup>
      {/* Keyed by the read, so whatever reads Remote access again starts the draft again. */}
      {state.data && (
        <ConnectionForm
          key={state.dataUpdatedAt}
          settings={state.data.settings}
          isSaving={save.isPending}
          onApply={(change) => save.mutate(change)}
        />
      )}
    </>
  )
}
