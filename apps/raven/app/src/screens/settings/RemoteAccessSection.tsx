import {
  REMOTE_ACCESS_STATES,
  type RemoteAccessChange,
  type RemoteAccessDraft,
  type RemoteAccessSettings,
  type RemoteAccessState,
  type RemoteAccessStatus,
  draftNumberOf,
  isRemoteLimit,
  remoteAccessChangeOf,
  remoteAccessDraftOf,
} from '@raven/core'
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
import { type ComponentType, useState } from 'react'

import {
  SettingsAction,
  SettingsChoice,
  SettingsFact,
  SettingsField,
  SettingsGroup,
  SettingsItem,
  SettingsNotice,
  SettingsToggle,
  canEditSettings,
} from '@/layouts'
import { SETTINGS_MARKS, SETTINGS_TONES, type SettingsMark } from '@/layouts/settingsKit'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { type OwnerProps, forOwner } from '@/screens/settings/sectionViews'

const COPY = SETTINGS_COPY.remoteAccess
const { remoteStatus: STATUS, remoteConnection: CONNECTION, bandwidth: BANDWIDTH } = SETTING_ROWS

type StatusLook = { mark: SettingsMark; words: string; short: string }

// Each state's mark, its words on the status row, and its one word in the phone's list.
const STATUS_LOOKS = {
  [REMOTE_ACCESS_STATES.disabled]: {
    mark: SETTINGS_MARKS.info,
    words: REMOTE_ACCESS_STATUS_COPY[REMOTE_ACCESS_STATES.disabled],
    short: STATUS.short.off,
  },
  [REMOTE_ACCESS_STATES.unconfigured]: {
    mark: SETTINGS_MARKS.info,
    words: REMOTE_ACCESS_STATUS_COPY[REMOTE_ACCESS_STATES.unconfigured],
    short: STATUS.short.notSetUp,
  },
  [REMOTE_ACCESS_STATES.unchecked]: {
    mark: SETTINGS_MARKS.info,
    words: REMOTE_ACCESS_STATUS_COPY[REMOTE_ACCESS_STATES.unchecked],
    short: COPY.unchecked,
  },
  [REMOTE_ACCESS_STATES.reachable]: {
    mark: SETTINGS_MARKS.good,
    words: REMOTE_ACCESS_STATUS_COPY[REMOTE_ACCESS_STATES.reachable],
    short: STATUS.short.reachable,
  },
  [REMOTE_ACCESS_STATES.unreachable]: {
    mark: SETTINGS_MARKS.bad,
    words: REMOTE_ACCESS_STATUS_COPY[REMOTE_ACCESS_STATES.unreachable],
    short: STATUS.short.unreachable,
  },
} as const satisfies Record<RemoteAccessStatus['state'], StatusLook>

const LIMIT_OPTIONS = isRemoteLimit.values.map((key) => ({
  key,
  label: remoteLimitLabelOf(key),
  hint: null,
}))

type StatusRowsProps = { state: RemoteAccessState; isChecking: boolean; onCheck: () => void }

/**
 * Whether the server is reachable from outside, when that was last checked, and its two
 * addresses. Check again is under the thumb alone: on a TV nothing here is asked of the server
 * but what it holds.
 */
const StatusRows = ({ state, isChecking, onCheck }: StatusRowsProps) => {
  const { status } = state
  const { mark, words } = STATUS_LOOKS[status.state]
  const warning = remoteWarningOf(status)
  const { home, outside } = remoteAddressLinesOf(state)
  return (
    <>
      <SettingsItem
        button={
          canEditSettings
            ? { text: STATUS.checkAgain, isDisabled: isChecking, onPress: onCheck }
            : null
        }
        hint={isChecking ? COPY.checking : remoteCheckedLineOf(status)}
        label={words}
        mark={mark}
      />
      {warning !== null && <SettingsNotice isAlert text={warning} />}
      <SettingsFact isCode label={STATUS.home} value={home} />
      <SettingsFact isCode label={STATUS.outside} value={outside} />
    </>
  )
}

type ConnectionProps = {
  settings: RemoteAccessSettings
  isSaving: boolean
  onApply: (change: RemoteAccessChange) => void
}

// The fields that hold a number, which a hardware keyboard can still type words in.
const NUMBER_FIELDS = ['publicPort', 'privatePort', 'uploadMbps'] as const

// The connection and its bandwidth as one form: nothing is saved until Apply, which checks again from outside.
const ConnectionForm = ({ settings, isSaving, onApply }: ConnectionProps) => {
  const [draft, setDraft] = useState(() => remoteAccessDraftOf(settings))
  const edit = (change: Partial<RemoteAccessDraft>) =>
    setDraft((current) => ({ ...current, ...change }))
  const hasBadNumber = NUMBER_FIELDS.some((field) => Number.isNaN(draftNumberOf(draft[field])))
  return (
    <>
      <SettingsGroup heading={CONNECTION.heading} scope={SETTING_SCOPES.everyone}>
        <SettingsToggle
          hint={CONNECTION.enableHint}
          isOn={draft.isEnabled}
          label={CONNECTION.enable}
          onToggle={(isEnabled) => edit({ isEnabled })}
        />
        <SettingsField
          hint={CONNECTION.hostnameHint}
          label={CONNECTION.hostname}
          onChangeText={(hostname) => edit({ hostname })}
          value={draft.hostname}
        />
        <SettingsField
          hint={CONNECTION.publicPortHint}
          isNumber
          label={CONNECTION.publicPort}
          onChangeText={(publicPort) => edit({ publicPort })}
          value={draft.publicPort}
        />
        <SettingsField
          hint={CONNECTION.privatePortHint}
          isNumber
          label={CONNECTION.privatePort}
          onChangeText={(privatePort) => edit({ privatePort })}
          placeholder={COPY.privatePortPlaceholder}
          value={draft.privatePort}
        />
      </SettingsGroup>
      <SettingsGroup
        heading={BANDWIDTH.heading}
        note={remoteStreamsNoteOf(draft)}
        scope={SETTING_SCOPES.everyone}
      >
        <SettingsField
          isNumber
          label={BANDWIDTH.upload}
          onChangeText={(uploadMbps) => edit({ uploadMbps })}
          value={draft.uploadMbps}
        />
        <SettingsChoice
          hint={BANDWIDTH.limitHint}
          label={BANDWIDTH.limit}
          onChoose={(remoteLimit) => edit({ remoteLimit })}
          options={LIMIT_OPTIONS}
          value={draft.remoteLimit}
        />
        {hasBadNumber && <SettingsNotice isAlert text={COPY.badNumber} />}
        <SettingsAction
          button={{
            text: BANDWIDTH.apply,
            tone: SETTINGS_TONES.primary,
            isDisabled: isSaving || hasBadNumber,
            onPress: () => onApply(remoteAccessChangeOf(draft)),
          }}
          label={null}
        />
      </SettingsGroup>
    </>
  )
}

// The connection where it is only read, on a TV: whether it is on, and what a stream is held to.
const ConnectionFacts = ({ settings }: ConnectionProps) => (
  <SettingsGroup
    heading={CONNECTION.heading}
    note={CONNECTION.elsewhere}
    scope={SETTING_SCOPES.everyone}
  >
    <SettingsFact label={CONNECTION.enable} value={settings.isEnabled ? COPY.on : COPY.off} />
    <SettingsFact label={BANDWIDTH.limit} value={remoteLimitLabelOf(settings.remoteLimit)} />
  </SettingsGroup>
)

const Connection: ComponentType<ConnectionProps> = canEditSettings
  ? ConnectionForm
  : ConnectionFacts

/**
 * How the server is reached away from home: whether it is, its two addresses, the public
 * hostname and port, and how much of the upload a remote stream may take.
 */
export const RemoteAccessSection = forOwner(({ session: { api } }: OwnerProps) => {
  const { state, save } = useServerRemoteAccess({ api })
  return (
    <>
      <SettingsGroup heading={STATUS.heading} scope={SETTING_SCOPES.everyone}>
        {state.isPending && <SettingsNotice text={SETTINGS_COPY.reading} />}
        {state.error !== null && <SettingsNotice isAlert text={state.error.message} />}
        {state.data !== undefined && (
          <StatusRows
            isChecking={save.isPending}
            onCheck={() => save.mutate({})}
            state={state.data}
          />
        )}
        {save.error !== null && (
          <SettingsNotice isAlert text={SETTINGS_COPY.saveFailed(save.error.message)} />
        )}
      </SettingsGroup>
      {/* Keyed by the read, so whatever reads Remote access again starts the draft again. */}
      {state.data !== undefined && (
        <Connection
          key={state.dataUpdatedAt}
          isSaving={save.isPending}
          onApply={(change) => save.mutate(change)}
          settings={state.data.settings}
        />
      )}
    </>
  )
})

// Where remote access stands, in a word; nothing until it is read.
export const RemoteAccessValue = forOwner(({ session: { api } }: OwnerProps) => {
  const { data } = useServerRemoteAccess({ api }).state
  return data !== undefined && STATUS_LOOKS[data.status.state].short
})
