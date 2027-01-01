import { COPY, NOUNS, SAID, WORDS, plural } from '@/copy'
import { escape } from '@/dom'
import {
  CACHE,
  STATES,
  type Cache,
  type Count,
  type Item,
  type Kind,
  type Run,
  type State,
  type Test,
  type Where,
} from '@/model'
import { since, span } from '@/time'

type Stated = { state: State; restored?: boolean }
// The state a thing is drawn in: a pass that Nx restored has a color of its own.
export const tone = ({ state, restored }: Stated): State =>
  state === STATES.passed && restored ? STATES.restored : state

export const itemsOf = ({ shelves }: Pick<Run, 'shelves'>) => shelves.flatMap(({ items }) => items)

// Which checkout: its branch and its worktree, by name.
export const checkoutOf = ({ branch, sha, worktree }: Where) =>
  `<b>${escape(branch || SAID.commit(sha))}</b> ${SAID.inWorktree(escape(worktree))}`

const tookOf = ({ seconds, minutes }: Item) => {
  if (seconds !== undefined) return span(seconds)
  return minutes === undefined ? '' : plural({ count: minutes, word: NOUNS.minute })
}

type ItemOfKind = { item: Item; kind: Kind }
export const statusOf = ({ item, kind }: ItemOfKind) => {
  const took = tookOf(item)
  const said = {
    [STATES.waiting]: COPY.waiting,
    [STATES.running]: `${WORDS[kind].doing} ${since(item.started)}`,
    [STATES.passed]: `${WORDS[kind].passed} ${took}`,
    [STATES.restored]: SAID.restoredIn(took),
    [STATES.flaky]: COPY.passedTwice,
    [STATES.failed]: SAID.failedAfter(took),
    [STATES.stopped]: COPY.stopped,
    [STATES.paused]: COPY.paused,
    [STATES.canceled]: COPY.canceled,
    [STATES.skipped]: COPY.skipped,
    [STATES.ended]: COPY.finished,
  } as const satisfies Record<State, string>
  return said[tone(item)]
}

const isOver = ({ state }: Test) => state !== STATES.waiting && state !== STATES.running
export const doneOf = ({ tests }: Item) => (tests ?? []).filter(isOver).length

// Before its first test a suite builds its app, which its log only calls by the suite's own name.
export const stepOf = (item: Item) => {
  const step = item.step ?? ''
  const isBuilding =
    (item.tests?.length ?? 0) > 0 && !doneOf(item) && (!step || /end to end/i.test(step))
  return isBuilding ? COPY.buildingFirst : step
}

export const testsSaid = (item: Item) => {
  const all = item.tests?.length ?? 0
  if (!all || item.state === STATES.waiting) return ''
  if (item.state !== STATES.running)
    return `<span class="count">${plural({ count: all, word: NOUNS.test })}</span>`
  const done = doneOf(item)
  return `<span class="count">${SAID.testsDone({ done, all })}</span><span class="meter" aria-hidden="true"><i style="width:${(done / all) * 100}%"></i></span>`
}

const CACHE_ON = 'on'
type CacheShown = Cache | typeof CACHE_ON

type CacheRow = { state: CacheShown; text: string }
const cacheRow = ({ state, text }: CacheRow) =>
  `<span class="cache ${state}"><svg viewBox="0 3 24 18" aria-hidden="true"><use href="#nx-logo" width="24" height="24"/></svg>${text}</span>`

const reusedSaid = (count: Count | null | undefined) => {
  const [hits, of] = count ?? [0, 0]
  return hits && hits < of ? SAID.reused({ hits, of }) : ''
}

// Whether the app built before a device's tests came whole from the cache.
const buildOf = ({ nx: { build } }: Item): Cache | null => {
  if (!build) return null
  return build[0] === build[1] ? CACHE.hit : CACHE.miss
}

// What Nx's cache did for an app's build.
const buildCache = (item: Item) => {
  const state: CacheShown = item.nx.result ?? CACHE_ON
  const reused = state === CACHE.miss ? reusedSaid(item.reused) : ''
  return cacheRow({ state, text: `${SAID.cache(state)}${reused}` })
}

// What it did for a suite, after the app built before its tests, which uses it either way.
const suiteCache = (item: Item) => {
  const state: CacheShown = item.nx.result ?? CACHE_ON
  const tests = {
    [CACHE.hit]: COPY.reusedPass,
    [CACHE.miss]: COPY.ranTests,
    [CACHE_ON]: item.state === STATES.running ? COPY.runningTests : COPY.cacheOn,
  } as const satisfies Record<CacheShown, string>
  const own = cacheRow({ state, text: tests[state] })
  const build = buildOf(item)
  if (!build) return own
  const app = {
    [CACHE.hit]: COPY.reusedBuild,
    [CACHE.miss]: SAID.builtApp(reusedSaid(item.nx.build)),
  } as const satisfies Record<Cache, string>
  return cacheRow({ state: build, text: app[build] }) + own
}

export const CACHE_SAID = { builds: buildCache, e2e: suiteCache } as const satisfies Record<
  Kind,
  (item: Item) => string
>

const cacheTotals = (results: readonly (Cache | null)[]) => {
  const hits = results.filter((one) => one === CACHE.hit).length
  const misses = results.filter((one) => one === CACHE.miss).length
  if (!hits && !misses) return ''
  return `<b>${plural({ count: hits, word: NOUNS.hit })}</b>, <b>${plural({ count: misses, word: NOUNS.miss, many: NOUNS.misses })}</b>`
}

// What Nx's cache did for the whole run.
export const cacheLine = (run: Run) => {
  const items = itemsOf(run)
  const own = cacheTotals(items.map(({ nx }) => nx.result))
  const builds = cacheTotals(items.map(buildOf))
  return [own && SAID.cacheTotals(own), builds && SAID.appBuilds(builds)].filter(Boolean).join(' ')
}
