import { isRecord } from '@shared/http/guards'

/**
 * What the page is told: live.py writes the run going on to data.js, and history.py
 * the runs that are over. Each file calls one of the page's functions with its data.
 */

export const KINDS = { builds: 'builds', e2e: 'e2e' } as const
export type Kind = (typeof KINDS)[keyof typeof KINDS]

// A state is a class of page.css too, which gives it the same color wherever it shows.
export const STATES = {
  waiting: 'waiting',
  running: 'running',
  passed: 'passed',
  restored: 'restored',
  flaky: 'flaky',
  failed: 'failed',
  stopped: 'stopped',
  paused: 'paused',
  canceled: 'canceled',
  skipped: 'skipped',
  ended: 'ended',
} as const
export type State = (typeof STATES)[keyof typeof STATES]

export const JOB_STATES = {
  pass: 'pass',
  fail: 'fail',
  cancel: 'cancel',
  running: 'running',
  pending: 'pending',
  skipping: 'skipping',
} as const
export type JobState = (typeof JOB_STATES)[keyof typeof JOB_STATES]

export const DEVICES = {
  browser: 'browser',
  laptop: 'laptop',
  phone: 'phone',
  tablet: 'tablet',
  pair: 'pair',
  tv: 'tv',
  stick: 'stick',
} as const
export type Device = (typeof DEVICES)[keyof typeof DEVICES]

export const PRODUCTS = { raven: 'raven', wren: 'wren', maester: 'maester' } as const
export type Product = (typeof PRODUCTS)[keyof typeof PRODUCTS]

export const CACHE = { hit: 'hit', miss: 'miss' } as const
export type Cache = (typeof CACHE)[keyof typeof CACHE]

// What a place in the line is doing, and what was last asked of it.
export const PLACE_STATES = {
  waiting: 'waiting',
  running: 'running',
  stopping: 'stopping',
} as const
export const WANTED = { run: 'run', hold: 'hold', yield: 'yield', cancel: 'cancel' } as const

// How many came from Nx's cache, and of how many.
export type Count = readonly [hits: number, of: number]

type Nx = {
  result: Cache | null
  build: Count | null
}

export type Test = {
  name: string
  group: string
  state: State
  started?: number
  seconds?: number
  note?: string
  doing?: string
}

export type Item = {
  id: string
  title: string
  device: Device
  product: Product
  state: State
  nx: Nx
  restored?: boolean
  reused?: Count | null
  started?: number
  seconds?: number
  minutes?: number
  step?: string
  again?: boolean
  tests?: readonly Test[]
  lines?: readonly string[]
  log?: string
}

type Shelf = { title: string; items: readonly Item[] }

export type Where = { branch: string; sha: string; worktree: string }

export type Place = Where & {
  id: string
  asked: number
  wanted: string
  flags: readonly string[]
}

export type Current = { id: string; state: string; wanted: string }

export type Preparation = {
  title: string
  started: number
  step: string
  failed?: boolean
  lines?: readonly string[]
  log?: string
}

export type Job = { name: string; state: JobState; started: number | null; link: string }

export type PullRequest = {
  pr: string
  url: string
  groups: readonly { title: string; jobs: readonly Job[] }[]
}

export type Run = {
  kind: Kind
  written: number
  done: boolean
  over: boolean
  shelves: readonly Shelf[]
  started: number | null
  ended: number | null
  prep?: Preparation | null
  where?: Where | null
  halted?: State | null
  queue?: readonly Place[]
  current?: Current | null
  github?: PullRequest | null
  // The design this was written for, and the address of the page.
  page?: string | number
  url?: string | null
}

// A run that is over, as the history lists it.
export type PastRun = {
  id: string
  where: Where | null
  flags: readonly string[]
  started: number
  ended: number
  halted?: State | null
  suites: readonly { title: string; state: State; restored: boolean }[]
}

type Checkout = Where & { root: string }
export type Choices = {
  checkouts: readonly Checkout[]
  suites: readonly { title: string; script: string }[]
}

type OneOf = { value: unknown; of: Record<string, string> }
const isOneOf = ({ value, of }: OneOf) => Object.values<unknown>(of).includes(value)

const isString = (value: unknown) => typeof value === 'string'
const isNumber = (value: unknown) => typeof value === 'number'
const isMoment = (value: unknown) => value === null || isNumber(value)
type Check = (value: unknown) => boolean
const optional = (is: Check) => (value: unknown) => value == null || is(value)
const listOf = (is: Check) => (value: unknown) =>
  Array.isArray(value) && value.every((one) => is(one))

const isState = (value: unknown) => isOneOf({ value, of: STATES })

const isWhere = (value: unknown) =>
  isRecord(value) && isString(value.branch) && isString(value.sha) && isString(value.worktree)

const isTest = (value: unknown) =>
  isRecord(value) &&
  isString(value.name) &&
  isString(value.group) &&
  isState(value.state) &&
  optional(isNumber)(value.started) &&
  optional(isNumber)(value.seconds)

const isItem = (value: unknown) =>
  isRecord(value) &&
  isString(value.id) &&
  isString(value.title) &&
  isOneOf({ value: value.device, of: DEVICES }) &&
  isOneOf({ value: value.product, of: PRODUCTS }) &&
  isState(value.state) &&
  isRecord(value.nx) &&
  optional(listOf(isTest))(value.tests) &&
  optional(listOf(isString))(value.lines)

const isShelf = (value: unknown) =>
  isRecord(value) && isString(value.title) && listOf(isItem)(value.items)

const isPlace = (value: unknown) =>
  isRecord(value) &&
  isWhere(value) &&
  isString(value.id) &&
  isNumber(value.asked) &&
  isString(value.wanted) &&
  listOf(isString)(value.flags)

const isCurrent = (value: unknown) =>
  isRecord(value) && isString(value.id) && isString(value.state) && isString(value.wanted)

const isJob = (value: unknown) =>
  isRecord(value) &&
  isString(value.name) &&
  isOneOf({ value: value.state, of: JOB_STATES }) &&
  isString(value.link)

const isGroup = (value: unknown) =>
  isRecord(value) && isString(value.title) && listOf(isJob)(value.jobs)

const isPullRequest = (value: unknown) =>
  isRecord(value) && isString(value.pr) && isString(value.url) && listOf(isGroup)(value.groups)

const isPreparation = (value: unknown) =>
  isRecord(value) && isString(value.title) && isNumber(value.started) && isString(value.step)

export const isRun = (value: unknown): value is Run =>
  isRecord(value) &&
  isOneOf({ value: value.kind, of: KINDS }) &&
  isNumber(value.written) &&
  isMoment(value.started) &&
  isMoment(value.ended) &&
  listOf(isShelf)(value.shelves) &&
  optional(isWhere)(value.where) &&
  optional(isState)(value.halted) &&
  optional(isPreparation)(value.prep) &&
  optional(listOf(isPlace))(value.queue) &&
  optional(isCurrent)(value.current) &&
  optional(isPullRequest)(value.github)

const isPastSuite = (value: unknown) =>
  isRecord(value) && isString(value.title) && isState(value.state)

const isPastRun = (value: unknown) =>
  isRecord(value) &&
  isString(value.id) &&
  optional(isWhere)(value.where) &&
  listOf(isString)(value.flags) &&
  isNumber(value.started) &&
  isNumber(value.ended) &&
  optional(isState)(value.halted) &&
  listOf(isPastSuite)(value.suites)

export const isPastRuns = (value: unknown): value is readonly PastRun[] => listOf(isPastRun)(value)

const isCheckout = (value: unknown) => isWhere(value) && isRecord(value) && isString(value.root)

const isChoice = (value: unknown) =>
  isRecord(value) && isString(value.title) && isString(value.script)

export const isChoices = (value: unknown): value is Choices =>
  isRecord(value) && listOf(isCheckout)(value.checkouts) && listOf(isChoice)(value.suites)
