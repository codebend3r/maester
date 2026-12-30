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

export type Snapshot = {
  phase: Phase
  // The folder the checks run in, to tell one worktree's run from another's.
  checkout: string
  // Changes with the page's own code, so an open page knows to load itself again.
  design: string
  writtenAt: number
  startedAt: number | null
  endedAt: number | null
  log: string
  tasks: readonly Task[]
}

const DONE_STATES: ReadonlySet<State> = new Set([STATES.passed, STATES.restored, STATES.failed])
export const isDone = ({ state }: Pick<Task, 'state'>) => DONE_STATES.has(state)

type OneOf<Value> = { values: readonly Value[]; value: unknown }
const isOneOf = <Value>({ values, value }: OneOf<Value>) => values.some((one) => one === value)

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
  isOneOf({ values: Object.values(STATES), value: value.state }) &&
  isMoment(value.startedAt) &&
  isMoment(value.seconds) &&
  (value.stat === null || isStat(value.stat)) &&
  Array.isArray(value.lines) &&
  value.lines.every((line) => typeof line === 'string')

export const isSnapshot = (value: unknown): value is Snapshot =>
  isRecord(value) &&
  isOneOf({ values: Object.values(PHASES), value: value.phase }) &&
  typeof value.checkout === 'string' &&
  typeof value.design === 'string' &&
  typeof value.writtenAt === 'number' &&
  isMoment(value.startedAt) &&
  isMoment(value.endedAt) &&
  typeof value.log === 'string' &&
  Array.isArray(value.tasks) &&
  value.tasks.every(isTask)
