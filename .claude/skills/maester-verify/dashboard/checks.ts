import { STATES, isDone, type State, type Task } from '@/model'

// The checks `bun verify` runs, by Nx target, in the order the page shows them.

export const SHELVES = {
  rules: 'Repo rules',
  style: 'Style and lint',
  tests: 'Types and tests',
  builds: 'Builds and page quality',
  other: 'Needed first',
} as const
type Shelf = (typeof SHELVES)[keyof typeof SHELVES]

export const GLYPHS = {
  words: 'words',
  prompt: 'prompt',
  code: 'code',
  selector: 'selector',
  lines: 'lines',
  ts: 'ts',
  css: 'css',
  python: 'python',
  type: 'type',
  ticks: 'ticks',
  screen: 'screen',
  box: 'box',
  gauge: 'gauge',
  person: 'person',
  other: 'other',
} as const
export type Glyph = (typeof GLYPHS)[keyof typeof GLYPHS]

type CheckSpec = {
  target: string
  title: string
  shelf: Shelf
  glyph: Glyph
  // What it does, for a task whose own config keeps it out of Nx's cache.
  alwaysRunsTo?: string
}

const SPECS: readonly CheckSpec[] = [
  { target: 'spellcheck', title: 'Spelling', shelf: SHELVES.rules, glyph: GLYPHS.words },
  {
    target: 'one-command-per-script',
    title: 'One command per script',
    shelf: SHELVES.rules,
    glyph: GLYPHS.prompt,
  },
  { target: 'dead-code', title: 'Dead code', shelf: SHELVES.rules, glyph: GLYPHS.code },
  { target: 'dead-css', title: 'Dead CSS', shelf: SHELVES.rules, glyph: GLYPHS.selector },
  { target: 'format:check', title: 'Formatting', shelf: SHELVES.style, glyph: GLYPHS.lines },
  { target: 'lint:ts', title: 'TypeScript lint', shelf: SHELVES.style, glyph: GLYPHS.ts },
  { target: 'lint:css', title: 'CSS lint', shelf: SHELVES.style, glyph: GLYPHS.css },
  { target: 'lint:py', title: 'Python lint', shelf: SHELVES.style, glyph: GLYPHS.python },
  { target: 'typecheck', title: 'Types', shelf: SHELVES.tests, glyph: GLYPHS.type },
  { target: 'test', title: 'Unit tests', shelf: SHELVES.tests, glyph: GLYPHS.ticks },
  { target: 'test:screens', title: 'Screen tests', shelf: SHELVES.tests, glyph: GLYPHS.screen },
  { target: 'build', title: 'Builds', shelf: SHELVES.builds, glyph: GLYPHS.box },
  { target: 'lighthouse', title: 'Lighthouse', shelf: SHELVES.builds, glyph: GLYPHS.gauge },
  { target: 'axe', title: 'Accessibility', shelf: SHELVES.builds, glyph: GLYPHS.person },
  {
    target: 'install:device',
    title: 'install:device',
    shelf: SHELVES.other,
    glyph: GLYPHS.other,
    alwaysRunsTo: "installs Fire TV's packages",
  },
]

export type Check = CheckSpec & {
  state: State
  tasks: readonly Task[]
  done: number
  hits: number
  startedAt: number | null
  // From the first of its tasks to start to the last to end, the restored ones aside.
  seconds: number | null
}

const stateOf = (tasks: readonly Task[]): State => {
  const has = (state: State) => tasks.some((task) => task.state === state)
  if (has(STATES.failed)) return STATES.failed
  if (has(STATES.running)) return STATES.running
  if (has(STATES.waiting)) return tasks.some(isDone) ? STATES.running : STATES.waiting
  if (has(STATES.skipped)) return STATES.skipped
  return has(STATES.passed) ? STATES.passed : STATES.restored
}

type Built = { spec: CheckSpec; tasks: readonly Task[] }

const checkOf = ({ spec, tasks }: Built): Check => {
  const timed = tasks.flatMap(({ state, startedAt, seconds }) =>
    state === STATES.restored || startedAt === null ? [] : [{ startedAt, seconds }],
  )
  const ended = timed.flatMap(({ startedAt, seconds }) =>
    seconds === null ? [] : [startedAt + seconds * 1000],
  )
  const startedAt = timed.length ? Math.min(...timed.map((task) => task.startedAt)) : null
  return {
    ...spec,
    tasks,
    state: stateOf(tasks),
    done: tasks.filter(isDone).length,
    hits: tasks.filter(({ state }) => state === STATES.restored).length,
    startedAt,
    seconds: startedAt === null || !ended.length ? null : (Math.max(...ended) - startedAt) / 1000,
  }
}

export const checksOf = (tasks: readonly Task[]): readonly Check[] => {
  const known = new Set(SPECS.map(({ target }) => target))
  const others = [...new Set(tasks.map(({ target }) => target))]
    .filter((target) => !known.has(target))
    .map((target) => ({ target, title: target, shelf: SHELVES.other, glyph: GLYPHS.other }))
  return [...SPECS, ...others]
    .map((spec) => ({ spec, tasks: tasks.filter(({ target }) => target === spec.target) }))
    .filter((built) => built.tasks.length > 0)
    .map(checkOf)
}
