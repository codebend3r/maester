import {
  DEVICES,
  GROUPS,
  ROUTES,
  STATUSES,
  STEPS,
  STEP_KEYS,
  devicesOf,
  isOver,
  isSnapshot,
  parseJson,
  type Device,
  type StepKey,
  type Group,
  type Milestone,
  type Snapshot,
  type Status,
  type Step,
  type StepState,
} from '@/model'

const COPY = {
  title: 'Raven and Wren on every device',
  live: 'Live',
  reconnecting: 'Reconnecting',
  notStarted: 'Not started',
  compiling: 'Compiling',
  notATarget: 'Not a target',
  ciOnly: 'CI only',
  device: 'Device',
  raven: 'Raven',
  wren: 'Wren',
  mac: 'This Mac',
  windows: 'Raven for Windows',
  windowsRow: 'Windows',
  windowsNote: 'A Mac cannot build it; only a pull request’s checks do.',
  finished: 'finished',
  now: 'now',
  run: 'run',
  earlierRuns: 'Earlier runs',
  lastLines: 'Last log lines',
  inAll: 'in all',
  of: 'of',
  on: 'on',
} as const

const STATUS_LABELS = {
  [STATUSES.waiting]: 'Waiting',
  [STATUSES.running]: 'Running',
  [STATUSES.done]: 'Done',
  [STATUSES.warn]: 'Needs a look',
  [STATUSES.failed]: 'Failed',
} as const satisfies Record<Status, string>

const STAT_ORDER = [STATUSES.done, STATUSES.running, STATUSES.warn, STATUSES.failed] as const

const GROUP_LABELS = {
  [GROUPS.raven]: COPY.raven,
  [GROUPS.wren]: COPY.wren,
  [GROUPS.mac]: COPY.mac,
} as const satisfies Record<Group, string>

const PHASES = ['Prepare', 'Build', 'Connect', 'Install', 'Launch', 'Finish'] as const
const LAST_PHASE = PHASES.length - 1

const PHASE_RULES = [
  { pattern: /^(Regenerating|Deploying|Preparing)/, index: 0 },
  { pattern: /^(Building|Packaging|Signing|Notariz)/, index: 1 },
  { pattern: /^(Waiting|Looking|Relaying|Connecting)/, index: 2 },
  { pattern: /^(Installing|Removing|Auditing)/, index: 3 },
  { pattern: /^Launching/, index: 4 },
  {
    pattern:
      /(is on the|is open on|installed on the|installed but|Not deployed|is built|Gatekeeper)/,
    index: 5,
  },
] as const

const PHASE_STATES = {
  ahead: 'ahead',
  past: 'past',
  now: 'now',
  warn: 'warn',
  failed: 'failed',
} as const
type PhaseState = (typeof PHASE_STATES)[keyof typeof PHASE_STATES]

// How the phase a step has reached looks, by the step's status.
const REACHED_PHASE = {
  [STATUSES.waiting]: PHASE_STATES.ahead,
  [STATUSES.running]: PHASE_STATES.now,
  [STATUSES.done]: PHASE_STATES.past,
  [STATUSES.warn]: PHASE_STATES.warn,
  [STATUSES.failed]: PHASE_STATES.failed,
} as const satisfies Record<Status, PhaseState>

type MatrixColumn = typeof GROUPS.raven | typeof GROUPS.wren

// The step behind each cell of the apps-per-device table; Raven's Mac cell is its package.
const MATRIX = {
  [DEVICES.googleTv]: {
    [GROUPS.raven]: STEP_KEYS.ravenGoogleTv,
    [GROUPS.wren]: STEP_KEYS.wrenGoogleTv,
  },
  [DEVICES.appleTv]: {
    [GROUPS.raven]: STEP_KEYS.ravenAppleTv,
    [GROUPS.wren]: STEP_KEYS.wrenAppleTv,
  },
  [DEVICES.ios]: { [GROUPS.raven]: STEP_KEYS.ravenIos, [GROUPS.wren]: STEP_KEYS.wrenIos },
  [DEVICES.mac]: { [GROUPS.raven]: STEP_KEYS.macPackage, [GROUPS.wren]: null },
} as const satisfies Record<Device, Record<MatrixColumn, StepKey | null>>
const MATRIX_ROWS = [DEVICES.googleTv, DEVICES.appleTv, DEVICES.ios, DEVICES.mac] as const
const NONE = 'none'

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char,
  )

const duration = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  if (hours) return `${hours}h ${minutes % 60}m`
  if (minutes) return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`
  return `${seconds}s`
}

const clock = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

type Badge = { label: string; status: Status | typeof NONE; className?: string }
const badge = ({ label, status, className }: Badge) =>
  `<span class="badge ${className ?? ''}" data-status="${status}">${escapeHtml(label)}</span>`

type Clocked = { startedAt: number | null; endedAt: number | null }
// The ticker fills these in each second, so a card's HTML changes only when its step does.
const elapsed = ({ startedAt, endedAt }: Clocked) =>
  startedAt === null ? '' : `data-since="${startedAt}" data-until="${endedAt ?? ''}"`

const thisRun = (state: StepState): readonly Milestone[] =>
  state.milestones.filter((milestone) => milestone.run === state.run)

const phaseReached = (state: StepState) => {
  if (state.status === STATUSES.done) return LAST_PHASE
  const reached = thisRun(state).flatMap(
    (milestone) => PHASE_RULES.find(({ pattern }) => pattern.test(milestone.text))?.index ?? [],
  )
  if (reached.length) return Math.max(...reached)
  return state.status === STATUSES.waiting ? -1 : 0
}

type PhaseAt = { index: number; reached: number; status: Status }
const phaseState = ({ index, reached, status }: PhaseAt): PhaseState => {
  if (index < reached) return PHASE_STATES.past
  if (index > reached) return PHASE_STATES.ahead
  return REACHED_PHASE[status]
}

const phasesHtml = (state: StepState) => {
  const reached = phaseReached(state)
  return `<div class="phases">${PHASES.map(
    (name, index) =>
      `<span class="phase" data-state="${phaseState({ index, reached, status: state.status })}"><i class="phase-track"></i>${name}</span>`,
  ).join('')}</div>`
}

const currentHtml = (state: StepState) => {
  if (state.outcome.length)
    return `<ul class="outcome">${state.outcome.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`
  const last = thisRun(state).at(-1)
  if (last) return `<p class="current">${escapeHtml(last.text)}</p>`
  const idle = state.status === STATUSES.running ? COPY.compiling : COPY.notStarted
  return `<p class="current" data-idle="true">${idle}</p>`
}

const timelineHtml = (milestones: readonly Milestone[]) =>
  milestones.length
    ? `<ul class="timeline">${milestones
        .map(
          (milestone) =>
            `<li class="moment"><time class="moment-at">${clock(milestone.at)}</time><span>${escapeHtml(milestone.text)}</span></li>`,
        )
        .join('')}</ul>`
    : ''

const earlierHtml = (state: StepState) => {
  const earlier = state.milestones.filter((milestone) => milestone.run < state.run)
  if (!earlier.length) return ''
  return `<details class="fold" data-fold="earlier"><summary class="fold-summary">${COPY.earlierRuns} (${state.run - 1})</summary>${timelineHtml(earlier)}</details>`
}

const logHtml = (state: StepState) =>
  state.tail.length
    ? `<details class="fold" data-fold="log"><summary class="fold-summary">${COPY.lastLines} (${state.lines} ${COPY.inAll})</summary><pre class="log">${escapeHtml(state.tail.join('\n'))}</pre></details>`
    : ''

type Card = { step: Step; state: StepState }

const devicesHtml = ({ step, state }: Card) => {
  if (!step.isPerDevice) return ''
  const devices = devicesOf(state)
  if (!devices.length) return ''
  return `<div class="devices">${devices.map((device) => badge({ label: device.name, status: device.status })).join('')}</div>`
}

const subtitle = ({ step, state }: Card) =>
  state.run > 1 ? `${step.key} · ${COPY.run} ${state.run}` : step.key

const cardHeadHtml = ({ step, state }: Card) => `<div class="card-head">
    <span class="name">${escapeHtml(step.title)}</span>
    ${badge({ label: STATUS_LABELS[state.status], status: state.status, className: 'pill' })}
    <span class="sub">${escapeHtml(subtitle({ step, state }))}</span>
    <span class="time" ${elapsed(state)}></span>
  </div>`

const deviceCardHtml = ({ step, state }: Card) => `${cardHeadHtml({ step, state })}
  ${phasesHtml(state)}
  ${devicesHtml({ step, state })}
  ${currentHtml(state)}
  <section class="feed">${timelineHtml(thisRun(state))}${earlierHtml(state)}${logHtml(state)}</section>`

const compactCardHtml = ({ step, state }: Card) => `${cardHeadHtml({ step, state })}
  ${currentHtml(state)}
  ${logHtml(state)}`

type StateLookup = { snapshot: Snapshot; key: StepKey }
const stateOf = ({ snapshot, key }: StateLookup) =>
  snapshot.board.steps.find((state) => state.key === key)

type Cell = { snapshot: Snapshot; group: MatrixColumn; device: Device }
const cellHtml = ({ snapshot, group, device }: Cell) => {
  const key = MATRIX[device][group]
  const step = STEPS.find((candidate) => candidate.key === key)
  const state = key ? stateOf({ snapshot, key }) : undefined
  if (!step || !state) return badge({ label: COPY.notATarget, status: NONE })
  const devices = step.isPerDevice ? devicesOf(state) : []
  if (devices.length)
    return devices.map((item) => badge({ label: item.name, status: item.status })).join('')
  return badge({ label: STATUS_LABELS[state.status], status: state.status })
}

const matrixHtml = (snapshot: Snapshot) =>
  [COPY.device, COPY.raven, COPY.wren]
    .map((head) => `<span class="cell cell-head">${head}</span>`)
    .join('') +
  MATRIX_ROWS.map(
    (device) =>
      `<span class="cell">${device}</span><span class="cell">${cellHtml({ snapshot, group: GROUPS.raven, device })}</span><span class="cell">${cellHtml({ snapshot, group: GROUPS.wren, device })}</span>`,
  ).join('') +
  `<span class="cell">${COPY.windowsRow}</span><span class="cell">${badge({ label: COPY.ciOnly, status: NONE })}</span><span class="cell">${badge({ label: COPY.notATarget, status: NONE })}</span>`

const statsHtml = (snapshot: Snapshot) =>
  STAT_ORDER.map(
    (status) =>
      `<div class="stat" data-status="${status}"><b class="stat-count">${snapshot.board.steps.filter((state) => state.status === status).length}</b><span class="stat-label">${STATUS_LABELS[status]}</span></div>`,
  ).join('')

type Patch = { host: HTMLElement; key: string; html: string; className: string; area?: string }

// Each card keeps its element, so its scroll position and open folds survive an update.
const patch = ({ host, key, html, className, area }: Patch) => {
  const existing = host.querySelector<HTMLElement>(`[data-key="${key}"]`)
  const card = existing ?? host.appendChild(document.createElement('article'))
  card.dataset.key = key
  card.className = className
  if (area) card.style.gridArea = area
  if (card.dataset.html === html) return card
  const feed = card.querySelector<HTMLElement>('.feed')
  const isAtBottom = !feed || feed.scrollHeight - feed.scrollTop - feed.clientHeight < 40
  const scrollTop = feed?.scrollTop ?? 0
  const open = new Set(
    [...card.querySelectorAll<HTMLDetailsElement>('details[open]')].map(
      (fold) => fold.dataset.fold,
    ),
  )
  card.innerHTML = html
  card.dataset.html = html
  card.querySelectorAll<HTMLDetailsElement>('details').forEach((fold) => {
    fold.open = open.has(fold.dataset.fold)
  })
  const fresh = card.querySelector<HTMLElement>('.feed')
  if (fresh) fresh.scrollTop = isAtBottom ? fresh.scrollHeight : scrollTop
  return card
}

const byId = (id: string) => {
  const element = document.getElementById(id)
  if (!element) throw new Error(`The page has no #${id}`)
  return element
}

type View = { snapshot: Snapshot | null; skew: number }
const view: View = { snapshot: null, skew: 0 }

const serverNow = () => Date.now() - view.skew

const summaryText = (snapshot: Snapshot) => {
  const states = snapshot.board.steps
  const finished = states.filter((state) => isOver(state.status)).length
  const running = STEPS.find(
    (step) => stateOf({ snapshot, key: step.key })?.status === STATUSES.running,
  )
  const starts = states.flatMap((state) => state.startedAt ?? [])
  const ends = states.flatMap((state) => state.endedAt ?? [])
  const isRunning = !!running
  const lastAt = isRunning ? serverNow() : Math.max(...ends, ...starts)
  const total = starts.length ? ` · ${duration(lastAt - Math.min(...starts))}` : ''
  const now = running
    ? ` · ${COPY.now}: ${GROUP_LABELS[running.group]} ${COPY.on} ${running.title}`
    : ''
  return {
    text: `${finished} ${COPY.of} ${states.length} ${COPY.finished}${total}${now}`,
    finished,
    total: states.length,
  }
}

const tick = () => {
  document.querySelectorAll<HTMLElement>('[data-since]').forEach((element) => {
    const since = Number(element.dataset.since)
    const until = element.dataset.until ? Number(element.dataset.until) : serverNow()
    element.textContent = duration(until - since)
  })
  if (!view.snapshot) return
  const summary = summaryText(view.snapshot)
  byId('summary').textContent = summary.text
  document.title = `${summary.finished}/${summary.total} · ${COPY.title}`
}

type CardSet = {
  snapshot: Snapshot
  host: HTMLElement
  steps: readonly Step[]
  html: (card: Card) => string
  className: string
  // The board names an area for each card; the Mac column just stacks them.
  isPlaced: boolean
}

const patchCards = ({ snapshot, host, steps, html, className, isPlaced }: CardSet) =>
  steps.forEach((step) => {
    const state = stateOf({ snapshot, key: step.key })
    if (!state) return
    const card = patch({
      host,
      key: step.key,
      html: html({ step, state }),
      className,
      area: isPlaced ? step.area : undefined,
    })
    card.dataset.status = state.status
  })

const render = (snapshot: Snapshot) => {
  view.snapshot = snapshot
  view.skew = Date.now() - snapshot.now
  const { finished, total } = summaryText(snapshot)
  byId('bar').style.width = `${(finished / total) * 100}%`
  byId('stats').innerHTML = statsHtml(snapshot)
  byId('matrix').innerHTML = matrixHtml(snapshot)

  const mac = byId('mac')
  patch({ host: mac, key: 'mac-head', html: COPY.mac, className: 'section-head' })
  patchCards({
    snapshot,
    host: mac,
    steps: STEPS.filter((step) => step.group === GROUPS.mac),
    html: compactCardHtml,
    className: 'card card-compact',
    isPlaced: false,
  })
  patch({
    host: mac,
    key: 'windows',
    html: `<div class="card-head"><span class="name">${COPY.windows}</span>${badge({ label: COPY.ciOnly, status: NONE, className: 'pill' })}</div><p class="current" data-idle="true">${COPY.windowsNote}</p>`,
    className: 'card card-compact',
  })

  const board = byId('board')
  ;[GROUPS.raven, GROUPS.wren].forEach((group) =>
    patch({
      host: board,
      key: `${group}-head`,
      html: GROUP_LABELS[group],
      className: 'section-head',
      area: `${group}-head`,
    }),
  )
  patchCards({
    snapshot,
    host: board,
    steps: STEPS.filter((step) => step.group !== GROUPS.mac),
    html: deviceCardHtml,
    className: 'card',
    isPlaced: true,
  })
  tick()
}

const connect = () => {
  const source = new EventSource(ROUTES.events)
  const live = byId('live')
  const liveText = byId('live-text')
  source.addEventListener('open', () => {
    live.dataset.on = 'true'
    liveText.textContent = COPY.live
  })
  source.addEventListener('error', () => {
    live.dataset.on = 'false'
    liveText.textContent = COPY.reconnecting
  })
  source.addEventListener('message', (message) => {
    const data = parseJson(message.data)
    if (isSnapshot(data)) render(data)
  })
}

connect()
setInterval(tick, 1000)
