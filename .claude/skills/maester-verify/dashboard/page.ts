import {
  HISTORY_LINK,
  LIVE_LINK,
  VIEWS,
  readAddress,
  writeAddress,
  type Address,
  type View,
} from '@/address'
import { GLYPHS, SHELVES, checksOf, type Check, type Glyph } from '@/checks'
import { bring, byId, escaped, exact, listed, number, plural, put, since, span } from '@/dom'
import {
  CALLS,
  PHASES,
  STATES,
  UNITS,
  isDone,
  isPastRuns,
  isSnapshot,
  type PastRun,
  type Snapshot,
  type State,
  type Task,
  type Unit,
} from '@/model'
import { PAST_COPY, historyHtml, momentOf, whereHtml } from '@/past'

const COPY = {
  title: 'Maester verify',
  starting: 'Getting the latest',
  queued: 'Waiting for another run',
  queuedStep: 'Another Nx run is going in this checkout. The checks start when it ends.',
  checking: 'Checking',
  checkingFor: 'Checking for',
  startingChecks: 'Starting the checks',
  passed: 'Every check passed',
  stopped: 'The run stopped early',
  live: 'This page keeps itself up to date.',
  over: 'This run is finished. The next one shows up here by itself.',
  stale: 'Nothing new for',
  staleWhy: 'The run has probably stopped.',
  close: 'Close',
  toLive: 'Latest run',
  time: 'Time',
  tasks: 'Tasks done',
  tests: 'Tests passed',
  files: 'Files checked',
  cache: 'From the Nx cache',
  trouble: 'What went wrong',
  log: 'Full log',
  slowest: 'What took longest',
  projects: 'Project by project',
  project: 'Project',
  notApplicable: 'does not apply',
  legend: 'Dotted: the check does not apply to that project.',
  rootReach: 'Repo rules: whole repo',
  see: 'See the projects of',
  theme: 'Theme',
  ways: 'Runs',
  waiting: 'Waiting',
  failed: 'Failed',
  didNotRun: 'Did not run',
  took: 'in',
  of: 'of',
  now: 'Now',
  more: 'more',
  ran: 'ran',
  fromCache: 'from the cache',
  tasksDone: 'tasks done',
  checksFailed: 'failed',
  projectWord: 'project',
  checkWord: 'check',
  cacheOn: 'Nx cache on',
  allHit: 'All from the Nx cache',
  alwaysRuns: 'Always runs',
  passedOne: 'Passed',
  hit: 'From the Nx cache',
  miss: 'Ran, now in the Nx cache',
  missFailed: 'Ran, and a failure is never cached',
} as const

const STATE_NAMES = {
  [STATES.passed]: 'ran and passed',
  [STATES.restored]: COPY.fromCache,
  [STATES.failed]: 'failed',
  [STATES.running]: 'running',
  [STATES.waiting]: 'waiting',
  [STATES.skipped]: 'did not run',
} as const satisfies Record<State, string>

const UNIT_NAMES = {
  [UNITS.tests]: 'test',
  [UNITS.files]: 'file',
  [UNITS.classes]: 'class',
} as const satisfies Record<Unit, string>

const THEMES = { system: 'system', light: 'light', dark: 'dark' } as const
type Theme = (typeof THEMES)[keyof typeof THEMES]
const THEME_NAMES = {
  [THEMES.system]: 'System',
  [THEMES.light]: 'Light',
  [THEMES.dark]: 'Dark',
} as const satisfies Record<Theme, string>
const THEME_KEY = 'theme'
const EVERY_MS = 1000
const RUNS_EVERY_MS = 15_000
const FILES = { live: 'data.js', runs: 'history/index.js' } as const
const STALE_MS = 15_000
const SLOWEST_SHOWN = 8

const PRODUCTS = [
  { title: 'Raven', pattern: /^@raven\/(?!wren)/ },
  { title: 'Wren', pattern: /^@(?:wren\/|raven\/wren)/ },
  { title: 'Sparrow', pattern: /^@sparrow\// },
  { title: 'Shared and tooling', pattern: /^(?!@(?:raven|wren|sparrow)\/)/ },
] as const

type Words = { text: string; size?: number }
const lettering = ({ text, size = 34 }: Words) =>
  `<text class="letters" x="80" y="${76 + size * 0.34}" font-size="${size}">${escaped(text)}</text>`
const strokes = (path: string) => `<path class="strokes" d="${path}"/>`

// What each check looks at, drawn on its screen.
const DRAWINGS = {
  [GLYPHS.words]: `${lettering({ text: 'Abc' })}${strokes('M50 98q5-6 10 0t10 0 10 0 10 0 10 0 10 0')}`,
  [GLYPHS.prompt]: strokes('M56 62l14 13-14 13M78 90h26'),
  [GLYPHS.code]: `${lettering({ text: '{ }' })}${strokes('M52 96 108 56')}`,
  [GLYPHS.selector]: `${lettering({ text: '.css' })}${strokes('M44 96 116 56')}`,
  [GLYPHS.lines]: strokes('M52 56h56M64 69h44M64 82h32M52 95h44'),
  [GLYPHS.ts]: lettering({ text: 'TS', size: 40 }),
  [GLYPHS.css]: lettering({ text: 'CSS' }),
  [GLYPHS.python]: lettering({ text: 'PY', size: 40 }),
  [GLYPHS.type]: lettering({ text: '<T>' }),
  [GLYPHS.ticks]: strokes(
    'M50 58l5 5 9-10M74 58h36M50 76l5 5 9-10M74 76h36M50 94l5 5 9-10M74 94h24',
  ),
  [GLYPHS.screen]: strokes(
    'M66 48h28a5 5 0 0 1 5 5v46a5 5 0 0 1-5 5H66a5 5 0 0 1-5-5V53a5 5 0 0 1 5-5ZM71 77l6 6 12-14',
  ),
  [GLYPHS.box]: strokes('M80 48l26 13v30L80 104 54 91V61ZM54 61l26 13 26-13M80 74v30'),
  [GLYPHS.gauge]: strokes('M52 92a29 29 0 1 1 56 0M80 86l14-20M78 86h4'),
  [GLYPHS.person]: strokes(
    'M80 46a4 4 0 1 0 .1 0M56 66l24 4 24-4M80 70v14M80 84l-11 19M80 84l11 19',
  ),
  [GLYPHS.other]: strokes('M60 76v.5M80 76v.5M100 76v.5'),
} as const satisfies Record<Glyph, string>

type Picture = { glyph: Glyph; state: State }
const picture = ({ glyph, state }: Picture) => `<svg class="${state}" viewBox="0 0 160 124">
<rect class="shell" x="10" y="24" width="140" height="94" rx="7"/>
<path class="lights" d="M19 31v.1M26 31v.1M33 31v.1"/>
<svg x="14" y="38" width="132" height="76" viewBox="14 38 132 76"><rect class="screen" x="14" y="38" width="132" height="76" rx="3"/>${DRAWINGS[glyph]}<rect class="beam" x="-16" y="38" width="70" height="76"/></svg></svg>`

const CACHE_STATES = { on: 'on', hit: 'hit', miss: 'miss' } as const
type CacheState = (typeof CACHE_STATES)[keyof typeof CACHE_STATES]

type CacheLine = { state: CacheState; text: string }
const cacheLine = ({ state, text }: CacheLine) =>
  `<span class="cache ${state}"><svg viewBox="0 3 24 18" aria-hidden="true"><path d="M11.987 14.138l-3.132 4.923-5.193-8.427-.012 8.822H0V4.544h3.691l5.247 8.833.005-3.998 3.044 4.759zm.601-5.761c.024-.048 0-3.784.008-3.833h-3.65c.002.059-.005 3.776-.003 3.833h3.645zm5.634 4.134a2.061 2.061 0 0 0-1.969 1.336 1.963 1.963 0 0 1 2.343-.739c.396.161.917.422 1.33.283a2.1 2.1 0 0 0-1.704-.88zm3.39 1.061c-.375-.13-.8-.277-1.109-.681-.06-.08-.116-.17-.176-.265a2.143 2.143 0 0 0-.533-.642c-.294-.216-.68-.322-1.18-.322a2.482 2.482 0 0 0-2.294 1.536 2.325 2.325 0 0 1 4.002.388.75.75 0 0 0 .836.334c.493-.105.46.36 1.203.518v-.133c-.003-.446-.246-.55-.75-.733zm2.024 1.266a.723.723 0 0 0 .347-.638c-.01-2.957-2.41-5.487-5.37-5.487a5.364 5.364 0 0 0-4.487 2.418c-.01-.026-1.522-2.39-1.538-2.418H8.943l3.463 5.423-3.379 5.32h3.54l1.54-2.366 1.568 2.366h3.541l-3.21-5.052a.7.7 0 0 1-.084-.32 2.69 2.69 0 0 1 2.69-2.691h.001c1.488 0 1.736.89 2.057 1.308.634.826 1.9.464 1.9 1.541a.707.707 0 0 0 1.066.596z"/></svg>${text}</span>`

const alwaysRunsWords = ({ alwaysRunsTo }: Check) =>
  alwaysRunsTo ? `${COPY.alwaysRuns}: ${escaped(alwaysRunsTo)}` : null

const cacheOf = (check: Check) => {
  const { done, hits, tasks } = check
  const alwaysRuns = alwaysRunsWords(check)
  if (alwaysRuns) return `<span class="count">${alwaysRuns}</span>`
  if (!done) return cacheLine({ state: CACHE_STATES.on, text: COPY.cacheOn })
  if (hits === tasks.length) return cacheLine({ state: CACHE_STATES.hit, text: COPY.allHit })
  if (hits === done)
    return cacheLine({ state: CACHE_STATES.hit, text: `${hits} ${COPY.fromCache}` })
  return cacheLine({
    state: CACHE_STATES.miss,
    text: `${done - hits} ${COPY.ran}, ${hits} ${COPY.fromCache}`,
  })
}

type Totalled = { tasks: readonly Task[]; unit: Unit }
const totalOf = ({ tasks, unit }: Totalled) =>
  tasks.reduce((total, { stat }) => total + (stat?.unit === unit ? stat.count : 0), 0)

const statWords = (tasks: readonly Task[]) =>
  Object.values(UNITS)
    .map((unit) => ({ unit, count: totalOf({ tasks, unit }) }))
    .filter(({ count }) => count > 0)
    .map(({ unit, count }) => plural({ count, word: UNIT_NAMES[unit] }))
    .join(', ')

const tookWords = (seconds: number | null) =>
  seconds === null ? '' : ` ${COPY.took} ${exact(seconds)}`

const statusOf = ({ state, startedAt, seconds }: Check) => {
  const words = {
    [STATES.waiting]: COPY.waiting,
    [STATES.running]:
      startedAt === null ? COPY.checking : `${COPY.checkingFor} ${since(startedAt)}`,
    [STATES.passed]: `${COPY.passedOne}${tookWords(seconds)}`,
    [STATES.restored]: COPY.passedOne,
    [STATES.failed]: `${COPY.failed}${tookWords(seconds)}`,
    [STATES.skipped]: COPY.didNotRun,
  } as const satisfies Record<State, string>
  return words[state]
}

const card = (check: Check) => {
  const { title, glyph, state, tasks, done, target } = check
  const all = tasks.length
  const stat = statWords(tasks)
  const isUnderWay = state === STATES.running
  const count = isUnderWay
    ? `${done} ${COPY.of} ${plural({ count: all, word: COPY.projectWord })}`
    : plural({ count: all, word: COPY.projectWord })
  return `<li class="card ${state}"><span class="stand" aria-hidden="true">${picture({ glyph, state })}</span>
<span class="label"><b>${escaped(title)}</b><span class="status">${statusOf(check)}</span><span class="count">${count}</span>
${isUnderWay ? `<progress class="meter" max="${all}" value="${done}" aria-label="${escaped(title)}"></progress>` : ''}
${stat ? `<span class="count">${stat}</span>` : ''}${cacheOf(check)}</span>
<button class="open" type="button" data-open="${escaped(target)}" aria-label="${COPY.see} ${escaped(title)}"></button></li>`
}

const shelvesHtml = (checks: readonly Check[]) =>
  Object.values(SHELVES)
    .map((shelf) => ({ shelf, held: checks.filter((check) => check.shelf === shelf) }))
    .filter(({ held }) => held.length > 0)
    .map(
      ({ shelf, held }) =>
        `<section class="shelf"><h2>${shelf}</h2><ul class="cards">${held.map(card).join('')}</ul></section>`,
    )
    .join('')

const tallyHtml = (tasks: readonly Task[]) =>
  Object.values(STATES)
    .map((state) => ({ state, count: tasks.filter((task) => task.state === state).length }))
    .filter(({ count }) => count > 0)
    .map(({ state, count }) => `<li class="${state}"><b>${count}</b> ${STATE_NAMES[state]}</li>`)
    .join('')

type Hero = { headline: string; step: string; state: State; shown: readonly Check[] }

type Run = { snapshot: Snapshot; checks: readonly Check[] }
const heroOf = ({ snapshot, checks }: Run): Hero => {
  const { phase, startedAt, endedAt, tasks } = snapshot
  const failed = checks.filter(({ state }) => state === STATES.failed)
  const running = tasks.filter(({ state }) => state === STATES.running)
  const busy = checks.filter(({ target }) => running.some((task) => task.target === target))
  const done = tasks.filter(isDone).length
  const first = checks.slice(0, 1)
  if (phase === PHASES.queued)
    return { headline: COPY.queued, step: COPY.queuedStep, state: STATES.waiting, shown: first }
  if (phase === PHASES.running) {
    const names = running.map(({ project, target }) => `${project} ${target}`)
    const now = names.slice(0, 4).map(escaped)
    const more = names.length > now.length ? [`${names.length - now.length} ${COPY.more}`] : []
    return {
      headline: busy.length
        ? `${COPY.checking} ${listed.format(busy.map(({ title }) => title.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase())))}`
        : COPY.startingChecks,
      step: `${done} ${COPY.of} ${tasks.length} ${COPY.tasksDone}${now.length ? `. ${COPY.now}: ${listed.format([...now, ...more])}` : ''}`,
      state: failed.length ? STATES.failed : STATES.running,
      shown: busy.length ? busy.slice(0, 2) : first,
    }
  }
  const took = startedAt && endedAt ? ` ${COPY.took} ${exact((endedAt - startedAt) / 1000)}` : ''
  const step = `${done} ${COPY.of} ${tasks.length} ${COPY.tasksDone}${took}.`
  if (failed.length) {
    const headline = `${plural({ count: failed.length, word: COPY.checkWord })} ${COPY.checksFailed}`
    return { headline, step, state: STATES.failed, shown: failed.slice(0, 2) }
  }
  if (done < tasks.length)
    return { headline: COPY.stopped, step, state: STATES.skipped, shown: first }
  return { headline: COPY.passed, step, state: STATES.passed, shown: first }
}

const factsHtml = ({ startedAt, endedAt, tasks }: Snapshot) => {
  const done = tasks.filter(isDone)
  const hits = tasks.filter(({ state }) => state === STATES.restored).length
  const share = done.length ? Math.round((hits / done.length) * 100) : 0
  const running = startedAt === null ? '0s' : since(startedAt)
  const facts = [
    {
      name: COPY.time,
      value: startedAt && endedAt ? exact((endedAt - startedAt) / 1000) : running,
    },
    { name: COPY.tasks, value: `${done.length} ${COPY.of} ${tasks.length}` },
    { name: COPY.cache, value: `${share}%` },
    { name: COPY.tests, value: number.format(totalOf({ tasks: done, unit: UNITS.tests })) },
    { name: COPY.files, value: number.format(totalOf({ tasks: done, unit: UNITS.files })) },
  ]
  return facts
    .map(({ name, value }) => `<div class="fact"><dt>${name}</dt><dd>${value}</dd></div>`)
    .join('')
}

const troubleHtml = ({ tasks, log }: Snapshot) => {
  const failed = tasks.filter(({ state }) => state === STATES.failed)
  if (!failed.length) return ''
  const articles = failed.map(
    ({ id, lines }) =>
      `<article class="failure failed"><h3>${escaped(id)}</h3><pre>${escaped(lines.join('\n'))}</pre><p class="path">${COPY.log}: ${escaped(log)}</p></article>`,
  )
  return `<h2>${COPY.trouble}</h2><section class="failures">${articles.join('')}</section>`
}

const slowestHtml = (tasks: readonly Task[]) => {
  const ran = tasks
    .flatMap(({ id, state, seconds }) =>
      seconds === null || state === STATES.restored ? [] : [{ id, state, seconds }],
    )
    .toSorted((one, other) => other.seconds - one.seconds)
    .slice(0, SLOWEST_SHOWN)
  const [longest] = ran
  if (!longest) return ''
  const rows = ran.map(
    ({ id, state, seconds }) =>
      `<li class="bar ${state}"><span class="name">${escaped(id)}</span><b>${exact(seconds)}</b><progress max="${longest.seconds}" value="${seconds}" aria-hidden="true"></progress></li>`,
  )
  return `<h2>${COPY.slowest}</h2><ol class="bars">${rows.join('')}</ol>`
}

const projectsOf = (tasks: readonly Task[]) =>
  [...new Set(tasks.map(({ project }) => project))].toSorted((one, other) =>
    one.localeCompare(other),
  )

// The root project: its repo rules read every project, so most have no task of their own for them.
const ROOT_PROJECT = 'maester'
const rowName = (project: string) => {
  const note = project === ROOT_PROJECT ? `<span class="reach">${COPY.rootReach}</span>` : ''
  return `${escaped(project)}${note}`
}

type Cell = { project: string; check: Check }
const projectsHtml = (checks: readonly Check[]) => {
  const tasks = checks.flatMap((check) => check.tasks)
  const cell = ({ project, check }: Cell) => {
    const task = check.tasks.find((one) => one.project === project)
    const words = `${project}, ${check.title}: ${task ? STATE_NAMES[task.state] : COPY.notApplicable}`
    return `<td><span class="square ${task?.state ?? 'none'}" role="img" title="${escaped(words)}" aria-label="${escaped(words)}"></span></td>`
  }
  const bodies = PRODUCTS.map(({ title, pattern }) => ({
    title,
    projects: projectsOf(tasks).filter((project) => pattern.test(project)),
  }))
    .filter(({ projects }) => projects.length > 0)
    .map(({ title, projects }) => {
      const rows = projects.map(
        (project) =>
          `<tr><th scope="row">${rowName(project)}</th>${checks.map((check) => cell({ project, check })).join('')}</tr>`,
      )
      return `<tbody><tr class="product"><th scope="rowgroup" colspan="${checks.length + 1}">${title}</th></tr>${rows.join('')}</tbody>`
    })
  const heads = checks.map(
    ({ title }) => `<th scope="col"><span class="column">${escaped(title)}</span></th>`,
  )
  return `<h2>${COPY.projects}</h2><p class="legend">${COPY.legend}</p><table class="matrix" style="--checks: ${checks.length}"><thead><tr><th scope="col">${COPY.project}</th>${heads.join('')}</tr></thead>${bodies.join('')}</table>`
}

const took = ({ state, startedAt, seconds }: Task) => {
  if (state === STATES.running) return startedAt === null ? '' : since(startedAt)
  if (state === STATES.passed || state === STATES.failed) return exact(seconds ?? 0)
  return state === STATES.restored ? COPY.passedOne : STATE_NAMES[state]
}

const TASK_NOTES = {
  [STATES.waiting]: '',
  [STATES.running]: '',
  [STATES.passed]: COPY.miss,
  [STATES.restored]: COPY.hit,
  [STATES.failed]: COPY.missFailed,
  [STATES.skipped]: '',
} as const satisfies Record<State, string>

type Held = {
  address: Address
  live: Snapshot | null
  past: Snapshot | null
  runs: readonly PastRun[]
}
const view: Held = { address: readAddress(location.hash), live: null, past: null, runs: [] }

// The run on the page: none in the history, nor while a past one is on its way.
const snapshotShown = () => {
  const held = {
    [VIEWS.live]: view.live,
    [VIEWS.history]: null,
    [VIEWS.past]: view.past,
  } as const satisfies Record<View, Snapshot | null>
  return held[view.address.view]
}

const sheet = () => {
  const box = byId('sheet')
  return box instanceof HTMLDialogElement ? box : null
}

const drawSheet = (checks: readonly Check[]) => {
  const check = checks.find(({ target }) => target === view.address.shown)
  if (!check) return
  const ordered = PRODUCTS.flatMap(({ title, pattern }) =>
    projectsOf(check.tasks)
      .filter((project) => pattern.test(project))
      .flatMap((project) => check.tasks.filter((task) => task.project === project))
      .map((task) => ({ title, task })),
  ).map((row, index) => ({ ...row, position: index + 1 }))
  const track = ordered.map(({ task }) => `<li class="${task.state}"></li>`).join('')
  const stat = statWords(check.tasks)
  put({ id: 'sheet-title', html: escaped(check.title) })
  put({
    id: 'sheet-sum',
    html: `<p>${statusOf(check)}.${stat ? ` ${stat}.` : ''}</p><ol class="track" aria-hidden="true">${track}</ol><ul class="tally">${tallyHtml(check.tasks)}</ul>`,
  })
  const packs = PRODUCTS.map(({ title }) => ({
    title,
    rows: ordered.filter((row) => row.title === title),
  })).filter(({ rows }) => rows.length > 0)
  const row = ({ task, position }: (typeof ordered)[number]) => {
    const cacheNote = alwaysRunsWords(check) ?? TASK_NOTES[task.state]
    const note = [statWords([task]), cacheNote].filter(Boolean).join('. ')
    return `<li class="${task.state}"><span class="number">${position}</span><span class="name">${escaped(task.project)}</span><span class="took">${took(task)}</span>${note ? `<span class="note">${note}</span>` : ''}</li>`
  }
  put({
    id: 'sheet-list',
    html: packs
      .map(
        ({ title, rows }) =>
          `<section class="pack"><h3>${title}</h3><ul>${rows.map(row).join('')}</ul></section>`,
      )
      .join(''),
  })
  if (!sheet()?.open) sheet()?.showModal()
}

const show = (target: string | null) => {
  if (view.address.view === VIEWS.history) return
  view.address = { ...view.address, shown: target }
  history.replaceState(null, '', writeAddress(view.address))
  const snapshot = snapshotShown()
  if (target && snapshot) drawSheet(checksOf(snapshot.tasks))
}

const draw = (snapshot: Snapshot) => {
  const checks = checksOf(snapshot.tasks)
  const { headline, step, state, shown } = heroOf({ snapshot, checks })
  byId('hero').className = `hero ${state}`
  put({ id: 'where', html: whereHtml(snapshot) })
  put({ id: 'headline', html: escaped(headline) })
  put({ id: 'step', html: step })
  put({ id: 'art', html: shown.map(picture).join('') })
  put({ id: 'track', html: checks.map((check) => `<li class="${check.state}"></li>`).join('') })
  put({ id: 'tally', html: tallyHtml(snapshot.tasks) })
  put({ id: 'facts', html: factsHtml(snapshot) })
  put({ id: 'shelves', html: shelvesHtml(checks) })
  put({ id: 'trouble', html: troubleHtml(snapshot) })
  put({ id: 'slowest', html: slowestHtml(snapshot.tasks) })
  put({ id: 'projects', html: projectsHtml(checks) })
  if (view.address.shown) drawSheet(checks)
}

const freshness = ({ phase, writtenAt }: Snapshot) => {
  if (phase === PHASES.over) return { isStale: false, text: COPY.over }
  const age = Date.now() - writtenAt
  // A run waiting for its turn writes once: the run it waits for may be writing here.
  if (phase === PHASES.queued || age < STALE_MS) return { isStale: false, text: COPY.live }
  return { isStale: true, text: `${COPY.stale} ${span(age / 1000)}. ${COPY.staleWhy}` }
}

const tick = () => {
  document.querySelectorAll<HTMLElement>('[data-since]').forEach((element) => {
    element.textContent = span((Date.now() - Number(element.dataset.since)) / 1000)
  })
  const snapshot = snapshotShown()
  byId('fresh').hidden = !snapshot
  if (!snapshot) return
  const isPast = view.address.view === VIEWS.past
  const { isStale, text } = isPast
    ? { isStale: false, text: `${PAST_COPY.startedOn} ${momentOf(snapshot.startedAt ?? 0)}.` }
    : freshness(snapshot)
  const { tasks, where } = snapshot
  byId('fresh').textContent = text
  byId('fresh').classList.toggle('stale', isStale)
  document.title = `${tasks.filter(isDone).length} ${COPY.of} ${tasks.length}, ${where.branch}, ${COPY.title}`
}

const LINKS = {
  live: `<a href="${LIVE_LINK}">${COPY.toLive}</a>`,
  history: `<a href="${HISTORY_LINK}">${PAST_COPY.history}</a>`,
} as const
const WAYS = {
  [VIEWS.live]: LINKS.history,
  [VIEWS.history]: LINKS.live,
  [VIEWS.past]: `${LINKS.live}${LINKS.history}`,
} as const satisfies Record<View, string>

const redraw = () => {
  const { view: name, shown } = view.address
  const snapshot = snapshotShown()
  put({ id: 'ways', html: WAYS[name] })
  put({ id: 'history', html: name === VIEWS.history ? historyHtml(view.runs) : '' })
  // The live run's own words say that it is on its way.
  byId('run').hidden = name !== VIEWS.live && !snapshot
  if (snapshot) draw(snapshot)
  if (!shown) sheet()?.close()
  if (name === VIEWS.history) document.title = `${PAST_COPY.history}, ${COPY.title}`
  tick()
}

const go = () => {
  view.address = readAddress(location.hash)
  if (view.address.view === VIEWS.past && (view.past?.id ?? null) !== view.address.id) {
    view.past = null
    bring(`history/${view.address.id}.js`)
  }
  redraw()
}

// The data files call these by name.
const receive = (next: unknown) => {
  if (!isSnapshot(next)) return
  if (view.live && view.live.design !== next.design) {
    location.reload()
    return
  }
  const isNew = (view.live?.writtenAt ?? null) !== next.writtenAt
  const isJustOver = next.phase === PHASES.over && (view.live?.phase ?? null) !== PHASES.over
  view.live = next
  if (isJustOver) bringRuns()
  if (isNew && view.address.view === VIEWS.live) redraw()
}
const receivePast = (next: unknown) => {
  if (!isSnapshot(next) || view.address.view !== VIEWS.past || next.id !== view.address.id) return
  view.past = next
  redraw()
}
const receiveRuns = (next: unknown) => {
  if (!isPastRuns(next)) return
  view.runs = next
  if (view.address.view === VIEWS.history) redraw()
}
Object.assign(globalThis, {
  [CALLS.live]: receive,
  [CALLS.past]: receivePast,
  [CALLS.runs]: receiveRuns,
})

const load = () => bring(FILES.live)
const bringRuns = () => bring(FILES.runs)

const useTheme = (theme: string) => {
  if (theme === THEMES.light || theme === THEMES.dark)
    document.documentElement.dataset.theme = theme
  else delete document.documentElement.dataset.theme
}

const startTheme = () => {
  const saved = localStorage.getItem(THEME_KEY) ?? THEMES.system
  useTheme(saved)
  byId('theme').innerHTML = Object.entries(THEME_NAMES)
    .map(
      ([value, name]) =>
        `<label><input type="radio" name="theme" value="${value}"${value === saved ? ' checked' : ''} /><span>${name}</span></label>`,
    )
    .join('')
  byId('theme').addEventListener('change', ({ target }) => {
    if (!(target instanceof HTMLInputElement)) return
    useTheme(target.value)
    localStorage.setItem(THEME_KEY, target.value)
  })
}

startTheme()
byId('headline').textContent = COPY.starting
byId('close').textContent = COPY.close
byId('theme').setAttribute('aria-label', COPY.theme)
byId('ways').setAttribute('aria-label', COPY.ways)
byId('close').addEventListener('click', () => sheet()?.close())
byId('sheet').addEventListener('close', () => show(null))
document.addEventListener('click', ({ target }) => {
  if (!(target instanceof Element)) return
  if (target === sheet()) sheet()?.close()
  const open = target.closest('[data-open]')
  if (open instanceof HTMLElement) show(open.dataset.open ?? null)
})
window.addEventListener('hashchange', go)
go()
load()
bringRuns()
setInterval(load, EVERY_MS)
setInterval(bringRuns, RUNS_EVERY_MS)
setInterval(tick, EVERY_MS)
