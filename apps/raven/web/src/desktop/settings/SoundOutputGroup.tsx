import {
  AUDIO_DEVICES,
  AUDIO_PROFILES,
  type AudioProfile,
  CARRIED_FORMATS,
  carriesPassthrough,
  DESKTOP_REPLIES,
  DESKTOP_REQUESTS,
  isPassthroughFormat,
  type OutputSettings,
} from '@raven/core'
import { SETTING_SCOPES } from '@raven/ui/headless'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ComponentType, useRef, useState } from 'react'
import { ChoiceRow, choicesFrom } from '@/components/SettingRows/ChoiceRow'
import { QueryRows } from '@/components/SettingRows/QueryRows'
import { RowProblem, RowSaid } from '@/components/SettingRows/RowNotes'
import { SegmentRow } from '@/components/SettingRows/SegmentRow'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { SwitchRow } from '@/components/SettingRows/SwitchRow'
import { refusalText } from '@/desktop/client'
import { outputQuery } from '@/desktop/output'
import { DESKTOP_QUERY_KEYS } from '@/desktop/queryKeys'
import { SOUND_OUTPUT_COPY as COPY } from '@/desktop/settings/copy'
import { useComputerName, useDesktop } from '@/stores/desktop'

const FORMAT_LABELS = {
  ac3: 'Dolby Digital (AC3)',
  dts: 'DTS',
} as const satisfies Record<(typeof CARRIED_FORMATS)[number], string>

const PROFILES = choicesFrom({ values: Object.values(AUDIO_PROFILES), words: COPY.profiles })

type ToggleFormatProps = {
  format: (typeof CARRIED_FORMATS)[number]
  isOn: boolean
}

type ToggleFormat = (props: ToggleFormatProps) => void

type ProfileRowsProps = {
  shown: OutputSettings
  onToggleFormat: ToggleFormat
  onSpatial: (isSpatial: boolean) => void
}

// Speakers or TV take no setting of their own.
const NoProfileRows = () => null

// The formats the receiver decodes, each sent to it as it is.
const PassthroughRows = ({ shown, onToggleFormat }: ProfileRowsProps) =>
  CARRIED_FORMATS.map((format) => (
    <SwitchRow
      key={format}
      label={FORMAT_LABELS[format]}
      hint={COPY.formatHint}
      isOn={shown.passthrough.includes(format)}
      onChange={(isOn) => onToggleFormat({ format, isOn })}
    />
  ))

const SpatialRow = ({ shown, onSpatial }: ProfileRowsProps) => (
  <SwitchRow
    label={COPY.spatial}
    hint={COPY.spatialHint}
    isOn={shown.spatial}
    onChange={onSpatial}
  />
)

// What each sound output adds beneath the choice.
const PROFILE_ROWS = {
  [AUDIO_PROFILES.pcm]: NoProfileRows,
  [AUDIO_PROFILES.passthrough]: PassthroughRows,
  [AUDIO_PROFILES.headphones]: SpatialRow,
} as const satisfies Record<AudioProfile, ComponentType<ProfileRowsProps>>

// What holds while sound goes to a receiver; null for the other outputs.
const passthroughNoteOf = (shown: OutputSettings | null): string | null => {
  if (shown === null || shown.profile !== AUDIO_PROFILES.passthrough) return null
  const volume = carriesPassthrough(shown) ? COPY.volumeOnReceiver : COPY.noFormats
  return `${COPY.passthroughNote} ${volume}`
}

type OutputPick = { id: number; apply: (base: OutputSettings) => OutputSettings }

// How Raven sends sound from this computer: mpv's audio output, passthrough and device.
export const SoundOutputGroup = () => {
  const { client } = useDesktop()
  const computer = useComputerName()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('')
  const [refusal, setRefusal] = useState('')
  // What the person chose and main has not answered yet, oldest first, shown over what main stores.
  const [picks, setPicks] = useState<readonly OutputPick[]>([])
  /**
   * One write at a time, each built from the last settings main confirmed, so a refused pick
   * never rides along in the write of a later one.
   */
  const writes = useRef<Promise<void>>(Promise.resolve())
  const confirmed = useRef<OutputSettings | null>(null)
  const nextId = useRef(0)

  const read = useQuery(outputQuery(client))

  const stored = read.data?.output ?? null
  const shown = stored === null ? null : picks.reduce((base, pick) => pick.apply(base), stored)

  const settle = (id: number) => setPicks((current) => current.filter((pick) => pick.id !== id))

  type WriteProps = { pick: OutputPick; base: OutputSettings }

  const write = async ({ pick, base }: WriteProps) => {
    const next = pick.apply(confirmed.current ?? base)
    const reply = await client.request({ type: DESKTOP_REQUESTS.writeOutput, output: next })
    if (reply.type !== DESKTOP_REPLIES.done) {
      settle(pick.id)
      setRefusal(refusalText({ reply, fallback: COPY.unsaved }))
      return
    }
    confirmed.current = next
    await queryClient.invalidateQueries({ queryKey: DESKTOP_QUERY_KEYS.output })
    settle(pick.id)
    setStatus(COPY.saved)
  }

  const change = (apply: OutputPick['apply']) => {
    if (stored === null) return
    // Emptied first: a live region announces a change, so the same text twice needs a gap.
    setStatus('')
    setRefusal('')
    nextId.current += 1
    const pick = { id: nextId.current, apply }
    setPicks((current) => [...current, pick])
    const base = stored
    writes.current = writes.current
      .then(() => write({ pick, base }))
      .catch(() => setRefusal(COPY.unsaved))
  }

  const choose = (changes: Partial<OutputSettings>) => change((base) => ({ ...base, ...changes }))

  const toggleFormat = ({ format, isOn }: ToggleFormatProps) =>
    change((base) => {
      const kept = base.passthrough.filter((candidate) => candidate !== format)
      const next = isOn ? [...kept, format] : kept
      return {
        ...base,
        passthrough: isPassthroughFormat.values.filter((candidate) => next.includes(candidate)),
      }
    })

  const devices = (read.data?.devices ?? []).filter((device) => device.name !== AUDIO_DEVICES.auto)
  const isListed = (name: string) => devices.some((device) => device.name === name)
  const isEngineReady = read.data?.isEngineReady ?? false
  const isDeviceListMissing = !isEngineReady || devices.length === 0
  const ProfileRows = PROFILE_ROWS[shown?.profile ?? AUDIO_PROFILES.pcm]

  return (
    <SettingGroup
      heading={COPY.heading}
      scope={SETTING_SCOPES.device}
      scopeName={COPY.scope(computer)}
      note={passthroughNoteOf(shown)}
    >
      <QueryRows query={read} count={2}>
        {() =>
          shown !== null && (
            <>
              <SegmentRow
                label={COPY.output}
                hint={COPY.profiles[shown.profile].hint}
                choices={PROFILES}
                value={shown.profile}
                onChange={(profile) => choose({ profile })}
              />
              <ChoiceRow
                label={COPY.device}
                hint={isDeviceListMissing ? COPY.noDeviceList : undefined}
                choices={[
                  { value: AUDIO_DEVICES.auto, label: COPY.systemDefault },
                  ...devices.map(({ name, description }) => ({ value: name, label: description })),
                ]}
                value={isListed(shown.device) ? shown.device : AUDIO_DEVICES.auto}
                isDisabled={!isEngineReady}
                onChange={(device) => choose({ device })}
              />
              <ProfileRows
                shown={shown}
                onToggleFormat={toggleFormat}
                onSpatial={(isSpatial) => choose({ spatial: isSpatial })}
              />
              {!isEngineReady && <RowSaid>{COPY.engineNotRunning}</RowSaid>}
            </>
          )
        }
      </QueryRows>
      <RowSaid>{status}</RowSaid>
      {refusal !== '' && <RowProblem>{refusal}</RowProblem>}
    </SettingGroup>
  )
}
