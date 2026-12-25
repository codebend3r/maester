/**
 * What /build-all-apps runs and how its dashboard reads the log: the steps in
 * order, the events run.ts writes, and the board server.ts folds them into. The
 * page imports it too, so it holds nothing that needs Node.
 */

import { isRecord } from '@shared/http/guards'

export const ROUTES = { page: '/', events: '/events' } as const

export const STATUSES = {
  waiting: 'waiting',
  running: 'running',
  done: 'done',
  warn: 'warn',
  failed: 'failed',
} as const
export type Status = (typeof STATUSES)[keyof typeof STATUSES]

export const GROUPS = { mac: 'mac', raven: 'raven', wren: 'wren' } as const
export type Group = (typeof GROUPS)[keyof typeof GROUPS]

export const DEVICES = {
  googleTv: 'Google TV Streamer',
  appleTv: 'Apple TV',
  ios: 'iPads and iPhone',
  mac: 'Mac',
} as const
export type Device = (typeof DEVICES)[keyof typeof DEVICES]

export const STEP_KEYS = {
  install: 'mac:install',
  build: 'mac:build',
  ravenGoogleTv: 'raven:deploy:android-tv',
  ravenAppleTv: 'raven:deploy:tvos',
  ravenIos: 'raven:deploy:ios',
  macPackage: 'mac:package',
  wrenIos: 'wren:deploy:ios',
  wrenGoogleTv: 'wren:tv:deploy:android-tv',
  wrenAppleTv: 'wren:tv:deploy:tvos',
} as const
export type StepKey = (typeof STEP_KEYS)[keyof typeof STEP_KEYS]

type StepSpec = {
  key: StepKey
  group: Group
  title: string
  device: Device
  area: string
  isPerDevice: boolean
}

export const STEPS = [
  {
    key: STEP_KEYS.install,
    group: GROUPS.mac,
    title: 'Install',
    device: DEVICES.mac,
    area: 'install',
    isPerDevice: false,
  },
  {
    key: STEP_KEYS.build,
    group: GROUPS.mac,
    title: 'Every project builds',
    device: DEVICES.mac,
    area: 'build',
    isPerDevice: false,
  },
  {
    key: STEP_KEYS.ravenGoogleTv,
    group: GROUPS.raven,
    title: DEVICES.googleTv,
    device: DEVICES.googleTv,
    area: 'raven-gtv',
    isPerDevice: false,
  },
  {
    key: STEP_KEYS.ravenAppleTv,
    group: GROUPS.raven,
    title: DEVICES.appleTv,
    device: DEVICES.appleTv,
    area: 'raven-atv',
    isPerDevice: false,
  },
  {
    key: STEP_KEYS.ravenIos,
    group: GROUPS.raven,
    title: DEVICES.ios,
    device: DEVICES.ios,
    area: 'raven-ios',
    isPerDevice: true,
  },
  {
    key: STEP_KEYS.macPackage,
    group: GROUPS.mac,
    title: 'Raven for Mac (build only)',
    device: DEVICES.mac,
    area: 'package',
    isPerDevice: false,
  },
  {
    key: STEP_KEYS.wrenIos,
    group: GROUPS.wren,
    title: DEVICES.ios,
    device: DEVICES.ios,
    area: 'wren-ios',
    isPerDevice: true,
  },
  {
    key: STEP_KEYS.wrenGoogleTv,
    group: GROUPS.wren,
    title: DEVICES.googleTv,
    device: DEVICES.googleTv,
    area: 'wren-gtv',
    isPerDevice: false,
  },
  {
    key: STEP_KEYS.wrenAppleTv,
    group: GROUPS.wren,
    title: DEVICES.appleTv,
    device: DEVICES.appleTv,
    area: 'wren-atv',
    isPerDevice: false,
  },
] as const satisfies readonly StepSpec[]

export type Step = (typeof STEPS)[number]

export const isStepKey = (value: unknown): value is StepKey =>
  typeof value === 'string' && Object.values(STEP_KEYS).some((key) => key === value)

export const EVENT_KINDS = { start: 'start', line: 'line', exit: 'exit' } as const

type StartEvent = { kind: typeof EVENT_KINDS.start; at: number; step: StepKey }
type LineEvent = { kind: typeof EVENT_KINDS.line; at: number; step: StepKey; text: string }
type ExitEvent = { kind: typeof EVENT_KINDS.exit; at: number; step: StepKey; code: number }
export type LogEvent = StartEvent | LineEvent | ExitEvent

// Each log line and each server-sent frame is JSON; a line cut mid-write reads as nothing.
export const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export const isLogEvent = (value: unknown): value is LogEvent => {
  if (!isRecord(value)) return false
  if (typeof value.at !== 'number' || !isStepKey(value.step)) return false
  if (value.kind === EVENT_KINDS.start) return true
  if (value.kind === EVENT_KINDS.line) return typeof value.text === 'string'
  if (value.kind === EVENT_KINDS.exit) return typeof value.code === 'number'
  return false
}

export type Milestone = { at: number; text: string; run: number }

export type StepState = {
  key: StepKey
  status: Status
  run: number
  startedAt: number | null
  endedAt: number | null
  lines: number
  tail: readonly string[]
  milestones: readonly Milestone[]
  outcome: readonly string[]
  hasWarning: boolean
}

export type Board = { steps: readonly StepState[] }

const TAIL_LINES = 14
const MILESTONE = /^==> (.*)$/
const FAILURE =
  /(BUILD FAILED|\*\* (ARCHIVE|BUILD) FAILED \*\*|Failed tasks:|install on .* failed|error: .*exited with code [1-9])/
const OUTCOME =
  /( is on the | is open on: |is installed on the|is installed but not opened|Not deployed|Mac package is built)/
const WARNING = /(asleep|is installed but not opened|Not deployed|not reachable|is locked)/
// The iOS deploys print several closing lines, so they end when the next step starts or the run exits.
const FINAL = /( is on the |is installed on the|Mac package is built)/

export const emptyBoard = (): Board => ({
  steps: STEPS.map((step) => ({
    key: step.key,
    status: STATUSES.waiting,
    run: 0,
    startedAt: null,
    endedAt: null,
    lines: 0,
    tail: [],
    milestones: [],
    outcome: [],
    hasWarning: false,
  })),
})

type AtStep = { step: StepState; at: number }
type LineAt = AtStep & { text: string }
type ExitAt = AtStep & { code: number }
type BoardEvent = { board: Board; event: LogEvent }

export const isOver = (status: Status) => status !== STATUSES.waiting && status !== STATUSES.running

const finish = ({ step, at }: AtStep): StepState => ({
  ...step,
  status: step.hasWarning ? STATUSES.warn : STATUSES.done,
  endedAt: step.endedAt ?? at,
})

const begin = ({ step, at }: AtStep): StepState => ({
  ...step,
  status: STATUSES.running,
  run: step.run + 1,
  startedAt: at,
  endedAt: null,
  outcome: [],
  hasWarning: false,
})

// A step another runs after has ended, whether or not it printed a closing line.
const settle = ({ step, at }: AtStep): StepState =>
  step.status === STATUSES.running ? finish({ step, at }) : step

const takeLine = ({ step, at, text }: LineAt): StepState => {
  const started = step.status === STATUSES.waiting ? begin({ step, at }) : step
  const counted = {
    ...started,
    lines: started.lines + 1,
    tail: [...started.tail.slice(1 - TAIL_LINES), text],
  }
  if (FAILURE.test(text)) return { ...counted, status: STATUSES.failed, endedAt: at }
  const milestone = text.match(MILESTONE)?.[1]
  if (!milestone) return counted
  const marked: StepState = {
    ...counted,
    milestones: [...counted.milestones, { at, text: milestone, run: counted.run }],
    outcome: OUTCOME.test(milestone) ? [...counted.outcome, milestone] : counted.outcome,
    hasWarning: counted.hasWarning || WARNING.test(milestone),
  }
  const isClosing = FINAL.test(milestone) && marked.status === STATUSES.running
  return isClosing ? finish({ step: marked, at }) : marked
}

const takeExit = ({ step, at, code }: ExitAt): StepState => {
  if (isOver(step.status)) return step
  if (code === 0) return finish({ step, at })
  return { ...step, status: STATUSES.failed, endedAt: at }
}

type StepEvent = { step: StepState; event: LogEvent }

const applyToStep = ({ step, event }: StepEvent): StepState => {
  if (event.kind === EVENT_KINDS.start) return begin({ step, at: event.at })
  if (event.kind === EVENT_KINDS.line) return takeLine({ step, at: event.at, text: event.text })
  return takeExit({ step, at: event.at, code: event.code })
}

export const applyEvent = ({ board, event }: BoardEvent): Board => ({
  steps: board.steps.map((step) =>
    step.key === event.step ? applyToStep({ step, event }) : settle({ step, at: event.at }),
  ),
})

export type DeviceState = { name: string; status: Status }

const DEVICE_RULES = [
  { pattern: /^Deploying .* to: /, status: STATUSES.waiting },
  {
    pattern: /^(Waiting for|Installing on|Launching on|Removing old builds from)/,
    status: STATUSES.running,
  },
  { pattern: /is open on:/, status: STATUSES.done },
  { pattern: /is locked|installed but not opened/, status: STATUSES.warn },
  { pattern: /not reachable|failed: skipped/, status: STATUSES.failed },
] as const

const listedIn = (text: string) => text.match(/^Deploying .* to: (.*)$/)?.[1]?.split(', ')

/**
 * Each iPad and iPhone an iOS deploy names, walked through every run in order,
 * so a run for some of them updates those and keeps what the rest last showed.
 */
export const devicesOf = (step: StepState): readonly DeviceState[] => {
  const everyName = [
    ...new Set(step.milestones.flatMap((milestone) => listedIn(milestone.text) ?? [])),
  ]
  // A later entry for a name replaces its earlier one in the Map and keeps its place.
  const latest = new Map(
    step.milestones.flatMap((milestone): [string, Status][] => {
      const rule = DEVICE_RULES.find(({ pattern }) => pattern.test(milestone.text))
      if (!rule) return []
      const names =
        listedIn(milestone.text) ?? everyName.filter((name) => milestone.text.includes(name))
      return names.map((name) => [name, rule.status])
    }),
  )
  const hasStopped = step.status === STATUSES.failed
  return [...latest].map(([name, status]) => ({
    name,
    status: hasStopped && status === STATUSES.running ? STATUSES.failed : status,
  }))
}

export type Snapshot = { now: number; board: Board }

const isStatus = (value: unknown): value is Status =>
  typeof value === 'string' && Object.values(STATUSES).some((status) => status === value)
const isNullableNumber = (value: unknown): value is number | null =>
  value === null || typeof value === 'number'
const isStringList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')
const isMilestone = (value: unknown): value is Milestone =>
  isRecord(value) &&
  typeof value.at === 'number' &&
  typeof value.text === 'string' &&
  typeof value.run === 'number'

const isStepState = (value: unknown): value is StepState =>
  isRecord(value) &&
  isStepKey(value.key) &&
  isStatus(value.status) &&
  typeof value.run === 'number' &&
  isNullableNumber(value.startedAt) &&
  isNullableNumber(value.endedAt) &&
  typeof value.lines === 'number' &&
  isStringList(value.tail) &&
  Array.isArray(value.milestones) &&
  value.milestones.every(isMilestone) &&
  isStringList(value.outcome) &&
  typeof value.hasWarning === 'boolean'

export const isSnapshot = (value: unknown): value is Snapshot =>
  isRecord(value) &&
  typeof value.now === 'number' &&
  isRecord(value.board) &&
  Array.isArray(value.board.steps) &&
  value.board.steps.every(isStepState)
