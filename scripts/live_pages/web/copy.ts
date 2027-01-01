import { JOB_STATES, KINDS, STATES, type JobState, type Kind, type State } from '@/model'

type Words = {
  thing: string
  things: string
  doing: string
  did: string
  done: string
  passed: string
  all: string
  idle: string
  hint: string
  closing: string
  history: string
  none: string
  replay: string
}

// What a run of each kind is called, and what it does.
export const WORDS = {
  [KINDS.builds]: {
    thing: 'app',
    things: 'Apps',
    doing: 'Building',
    did: 'built',
    done: 'Built',
    passed: 'Built in',
    all: 'Every app is built',
    idle: 'Waiting for the builds to start',
    hint: 'Each app shows up here as it is built.',
    closing: 'and waiting for the build to let go. This can take up to a minute.',
    history: 'History of the app builds',
    none: 'Pick at least one app.',
    replay:
      'It runs after everything already in line. Apps already built from the same code come from the cache.',
  },
  [KINDS.e2e]: {
    thing: 'suite',
    things: 'Suites',
    doing: 'Testing',
    did: 'passed',
    done: 'Tested',
    passed: 'Passed in',
    all: 'Every suite passed',
    idle: 'Waiting for the tests to start',
    hint: 'Each suite shows up here as it runs.',
    closing: 'and closing the devices it opened. This can take up to a minute.',
    history: 'History of the end to end runs',
    none: 'Pick at least one suite.',
    replay:
      'It runs after everything already in line. Suites that passed on the same code replay from the cache.',
  },
} as const satisfies Record<Kind, Words>

// The order the page's totals are said in, too.
export const ITEM_NAMES = {
  [STATES.passed]: 'passed',
  [STATES.restored]: 'restored',
  [STATES.flaky]: 'passed on retry',
  [STATES.failed]: 'failed',
  [STATES.stopped]: 'stopped',
  [STATES.paused]: 'paused',
  [STATES.canceled]: 'canceled',
  [STATES.running]: 'running',
  [STATES.waiting]: 'waiting',
} as const satisfies Partial<Record<State, string>>

export const TEST_NAMES = {
  [STATES.passed]: 'passed',
  [STATES.failed]: 'failed',
  [STATES.running]: 'running now',
  [STATES.ended]: 'finished, result to come',
  [STATES.skipped]: 'skipped',
  [STATES.waiting]: 'waiting',
} as const satisfies Partial<Record<State, string>>

export const JOB_NAMES = {
  [JOB_STATES.pass]: 'passed',
  [JOB_STATES.fail]: 'failed',
  [JOB_STATES.cancel]: 'canceled',
  [JOB_STATES.running]: 'running',
  [JOB_STATES.pending]: 'waiting',
  [JOB_STATES.skipping]: 'skipped',
} as const satisfies Record<JobState, string>

export const COPY = {
  allRuns: 'All runs',
  appleTvTests: 'The Apple TV tests all report together, when the suite ends.',
  backToLast: 'Back to the last run',
  backToLive: 'Back to the live run',
  betweenTests: 'Between tests.',
  branchUnknown: 'Branch not recorded',
  buildingFirst: 'Building the app before the first test',
  buildsBroken: 'The builds could not start',
  cacheOn: 'Nx cache on',
  cancelRun: 'Cancel run',
  canceled: 'Canceled',
  canceling: 'Canceling',
  everyTest: 'Every test',
  failed: 'Failed',
  finished: 'Finished',
  gettingReady: 'Getting the app ready',
  gettingStarted: 'Getting ready',
  history: 'History',
  historyEmpty: 'Every run is kept here once it is over.',
  hold: 'Hold',
  live: 'This page keeps itself up to date.',
  next: 'Starting the next one',
  noAnswer: 'The controls are not answering. Starting any run starts them again.',
  noTestYet: 'The first test has not started yet.',
  nothingRuns: 'Nothing is running',
  nothingWaits: 'Nothing is waiting.',
  notFinished: 'not finished',
  passed: 'Passed',
  passedTwice: 'Passed on the second try',
  pause: 'Pause',
  paused: 'Paused',
  pausing: 'Pausing',
  pressAgain: 'Press again to cancel',
  ranTests: 'Ran the tests',
  remove: 'Remove',
  resume: 'Resume',
  resumeOne: 'on hold. Resume one to go on.',
  reusedBuild: 'Reused the last app build',
  reusedPass: 'Reused the last pass',
  rightNow: 'Right now',
  runCanceled: 'This run was canceled',
  runNow: 'Run now',
  runPaused: 'This run is paused',
  runStopped: 'The run stopped early',
  runningTests: 'Running the tests',
  secondTry: 'Second try.',
  secondTryNow: 'This is its second try.',
  skipped: 'Skipped',
  startRun: 'Start a run',
  stopped: 'Stopped early',
  today: 'Today',
  trouble: 'What went wrong',
  troubleFlaky: 'Passed, but worth a look',
  underWay: 'Under way',
  upNext: 'Up next',
  waiting: 'Waiting',
  yesterday: 'Yesterday',
} as const

// What is counted, for `plural`.
export const NOUNS = {
  hit: 'hit',
  minute: 'minute',
  miss: 'miss',
  misses: 'misses',
  run: 'run',
  test: 'test',
} as const

const LIST = new Intl.ListFormat('en', { type: 'conjunction' })
export const list = (names: readonly string[]) => LIST.format(names)

type Counted = { count: number; word: string; many?: string }
export const plural = ({ count, word, many = `${word}s` }: Counted) =>
  `${count} ${count === 1 ? word : many}`

type Steps = { hits: number; of: number }
type Tests = { done: number; all: number }
type Numbered = { number: number; all: number; time: string }
type Pace = { mean: string; number: number; slowest: string; name: string }
type Timed = { title: string; time: string }
type Moment = { day: string; at: string }
type Total = { good: number; all: number; did: string }
type Good = { good: number; things: string; did: string }
type One = { title: string; did: string }
type Runs = { runs: string; totals: string; thing: string }
type Verb = { verb: string; where: string }
type Checked = { counts: string; link: string }

// The words that hold something of the run's own: a name, a time or a count, ready for the page.
export const SAID = {
  appBuilds: (totals: string) => `App builds: ${totals}.`,
  brokeDown: (title: string) => `${title} failed.`,
  builtApp: (reused: string) => `Built the app${reused}`,
  cache: (state: string) => `Nx cache ${state}`,
  cacheTotals: (totals: string) => `Nx cache: ${totals}.`,
  checked: ({ counts, link }: Checked) => `${counts} for ${link}`,
  commit: (sha: string) => `Commit ${sha}`,
  failed: (what: string) => `${what} failed`,
  failedAfter: (time: string) => `Failed after ${time}`,
  failedFirst: (count: number) => `${count} failed, `,
  forTime: ({ title, time }: Timed) => `${title} for ${time}`,
  goodOf: ({ good, things, did }: Good) => `${good} of ${things} ${did}.`,
  inTime: (time: string) => ` in ${time}`,
  inWorktree: (name: string) => `in worktree ${name}`,
  log: (path: string) => `Full log: ${path}`,
  moveDown: (who: string) => `Move ${who} down`,
  moveUp: (who: string) => `Move ${who} up`,
  nothingNew: (time: string) => `Nothing new for ${time}. The updater has probably stopped.`,
  ofWhere: ({ verb, where }: Verb) => `${verb} ${where}`,
  one: ({ title, did }: One) => `${title} ${did}`,
  pace: ({ mean, number, slowest, name }: Pace) =>
    `About ${mean} a test. The slowest is number ${number}, ${slowest}: ${name}.`,
  passedOnRetry: (what: string) => `Passed, ${what} on the second try`,
  pastRun: ({ day, at }: Moment) => `A past run, ${day} at ${at}`,
  pullRequest: (number: string) => `pull request ${number}`,
  restoredIn: (time: string) => `Restored in ${time}`,
  reused: ({ hits, of }: Steps) => `, ${hits} of ${of} steps reused`,
  runningFor: (time: string) => `Running for ${time}.`,
  runsSoFar: ({ runs, totals, thing }: Runs) =>
    `${runs} so far: ${totals}. Open one to see how each ${thing} went.`,
  seeTests: (title: string) => `See the tests of ${title}`,
  soFar: (time: string) => `${time} so far`,
  testingNumber: ({ number, all, time }: Numbered) => `Testing number ${number} of ${all}, ${time}`,
  testsDone: ({ done, all }: Tests) => `${done} of ${all} tests done`,
  thenStopped: (what: string) => `${what}, then stopped early`,
  total: ({ good, all, did }: Total) => `${good} of ${all} ${did}`,
  withFlags: (flags: string) => `, with ${flags}`,
  worktree: (name: string) => `Worktree ${name}`,
} as const
