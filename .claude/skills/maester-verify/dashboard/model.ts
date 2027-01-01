/**
 * What a `bun verify` run looks like to its page: every task with its state, and
 * the run around them. run.ts writes it and page.ts draws it, so it holds nothing
 * that needs Bun or a browser.
 */

import { isRecord } from '@shared/http/guards'

export const STATES = {
  waiting: 'waiting',
  running: 'running',
  passed: 'passed',
  restored: 'restored',
  failed: 'failed',
  skipped: 'skipped',
} as const
export type State = (typeof STATES)[keyof typeof STATES]

export const PHASES = { queued: 'queued', running: 'running', over: 'over' } as const
type Phase = (typeof PHASES)[keyof typeof PHASES]

// The functions the page answers to, each called by a script the run writes beside it.
export const CALLS = {
  live: 'receive',
  past: 'receivePast',
  runs: 'receiveRuns',
} as const
export type Call = (typeof CALLS)[keyof typeof CALLS]

export const UNITS = { tests: 'tests', files: 'files', classes: 'classes' } as const
export type Unit = (typeof UNITS)[keyof typeof UNITS]

export type Stat = { count: number; unit: Unit }

export type Task = {
  id: string
  project: string
  target: string
  state: State
  startedAt: number | null
  seconds: number | null
  stat: Stat | null
  // The end of what a failed task printed; empty for any other.
  lines: readonly string[]
}

// The code under test: the folder tells one worktree's run from another's.
export type Where = { worktree: string; branch: string; commit: string; isChanged: boolean }

export type Snapshot = {
  // Names the run's file in the history.
  id: string
  phase: Phase
  where: Where
  // What `bun verify` was handed, such as one project's name.
  args: readonly string[]
  // Changes with the page's own code, so an open page knows to load itself again.
  design: string
  writtenAt: number
  startedAt: number | null
  endedAt: number | null
  log: string
  tasks: readonly Task[]
}

// A run that is over, as the history lists it.
export type PastRun = Pick<Snapshot, 'id' | 'where' | 'args'> & {
  state: State
  startedAt: number
  endedAt: number
  tasks: number
  hits: number
  checks: readonly { title: string; state: State }[]
}

const DONE_STATES: ReadonlySet<State> = new Set([STATES.passed, STATES.restored, STATES.failed])
export const isDone = ({ state }: Pick<Task, 'state'>) => DONE_STATES.has(state)

// How a run ended.
export const resultOf = (tasks: readonly Task[]): State => {
  if (tasks.some(({ state }) => state === STATES.failed)) return STATES.failed
  return tasks.every(isDone) ? STATES.passed : STATES.skipped
}

type OneOf<Value> = { values: readonly Value[]; value: unknown }
const isOneOf = <Value>({ values, value }: OneOf<Value>) => values.some((one) => one === value)

const isState = (value: unknown): value is State =>
  isOneOf({ values: Object.values(STATES), value })

const isTexts = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((one) => typeof one === 'string')

const isWhere = (value: unknown): value is Where =>
  isRecord(value) &&
  typeof value.worktree === 'string' &&
  typeof value.branch === 'string' &&
  typeof value.commit === 'string' &&
  typeof value.isChanged === 'boolean'

const isMoment = (value: unknown) => value === null || typeof value === 'number'

const isStat = (value: unknown): value is Stat =>
  isRecord(value) &&
  typeof value.count === 'number' &&
  isOneOf({ values: Object.values(UNITS), value: value.unit })

const isTask = (value: unknown): value is Task =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.project === 'string' &&
  typeof value.target === 'string' &&
  isState(value.state) &&
  isMoment(value.startedAt) &&
  isMoment(value.seconds) &&
  (value.stat === null || isStat(value.stat)) &&
  isTexts(value.lines)

export const isSnapshot = (value: unknown): value is Snapshot =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  isOneOf({ values: Object.values(PHASES), value: value.phase }) &&
  isWhere(value.where) &&
  isTexts(value.args) &&
  typeof value.design === 'string' &&
  typeof value.writtenAt === 'number' &&
  isMoment(value.startedAt) &&
  isMoment(value.endedAt) &&
  typeof value.log === 'string' &&
  Array.isArray(value.tasks) &&
  value.tasks.every(isTask)

const isPastRun = (value: unknown): value is PastRun =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  isWhere(value.where) &&
  isTexts(value.args) &&
  isState(value.state) &&
  typeof value.startedAt === 'number' &&
  typeof value.endedAt === 'number' &&
  typeof value.tasks === 'number' &&
  typeof value.hits === 'number' &&
  Array.isArray(value.checks) &&
  value.checks.every(
    (check) => isRecord(check) && typeof check.title === 'string' && isState(check.state),
  )

export const isPastRuns = (value: unknown): value is readonly PastRun[] =>
  Array.isArray(value) && value.every(isPastRun)
