import { VIEWS, addressOf, readAddress, type Address } from '@/address'
import { addRun, drawControls, isServed, press } from '@/controls'
import { COPY, ITEM_NAMES, SAID, WORDS } from '@/copy'
import { picture } from '@/devices'
import { byId, dialog, escape, put, putOrHide, tally, IDS, FIELDS } from '@/dom'
import { drawGithub } from '@/github'
import { heroOf, isGood } from '@/hero'
import { KINDS, STATES, isPastRuns, isRun, type PastRun, type Run } from '@/model'
import { drawHistory } from '@/past'
import { drawSheet } from '@/sheet'
import { drawShelves, drawTrouble } from '@/shelves'
import { cacheLine, checkoutOf, itemsOf, tone } from '@/status'
import { clock, countUp, dayWithin, now, since, span } from '@/time'

const THEME_KEY = 'theme'
const THEMES = { system: 'system', light: 'light', dark: 'dark' } as const

const FILES = { live: 'data.js', runs: 'history/index.js' } as const
const EVERY = { second: 1000, live: 3000, runs: 15_000 } as const
// The updater writes every few seconds, so after this long it has stopped.
const STALE_AFTER = 75

type Page = Address & {
  live: Run | null
  past: Run | null
  runs: readonly PastRun[] | null
}
const page: Page = {
  view: VIEWS.live,
  live: null,
  past: null,
  pastId: null,
  runs: null,
  opened: null,
}

// The page's own address says it before any run does.
const kindOf = () =>
  page.live?.kind ??
  Object.values(KINDS).find((kind) => location.pathname.includes(`/${kind}/`)) ??
  KINDS.e2e

const shownRun = () => ({ live: page.live, past: page.past, history: null })[page.view]

type Link = { to: Address['view']; name: string }
const link = ({ to, name }: Link) =>
  `<a class="go" href="${addressOf({ view: to, pastId: null, opened: null })}">${name}</a>`

const drawWays = () => {
  const { view, live, runs } = page
  const toLive = { to: VIEWS.live, name: live && !live.done ? COPY.backToLive : COPY.backToLast }
  const toRuns = { to: VIEWS.history, name: view === VIEWS.past ? COPY.allRuns : COPY.history }
  const ways = [
    ...(view === VIEWS.live ? [] : [toLive]),
    ...(view === VIEWS.history || (runs?.length ?? 0) === 0 ? [] : [toRuns]),
  ]
  put({ id: IDS.ways, html: ways.map(link).join('') })
}

const drawHero = (run: Run) => {
  const { head, step, art, state } = heroOf(run)
  const isBroken = run.prep?.failed ?? false
  put({ id: IDS.headline, html: escape(head) })
  put({ id: IDS.step, html: step })
  put({
    id: IDS.art,
    html: art
      .map((item) => picture({ item, state: isBroken ? STATES.failed : tone(item) }))
      .join(''),
  })
  byId(IDS.hero).className = `hero ${state}`
  const { doing, done } = WORDS[run.kind]
  const where = run.where ? checkoutOf(run.where) : ''
  const testing = where && SAID.ofWhere({ verb: run.over ? done : doing, where })
  putOrHide({ id: IDS.where, html: testing })
}

const drawTotals = (run: Run) => {
  const states = itemsOf(run).map(tone)
  const { did } = WORDS[run.kind]
  const going = run.started && !run.over ? SAID.runningFor(since(run.started)) : ''
  put({ id: IDS.track, html: states.map((state) => `<li class="${state}"></li>`).join('') })
  put({ id: IDS.tally, html: tally({ names: { ...ITEM_NAMES, [STATES.passed]: did }, states }) })
  putOrHide({ id: IDS.nx, html: [going, cacheLine(run)].filter(Boolean).join(' ') })
}

const drawTitle = (run: Run) => {
  const items = itemsOf(run)
  const bad = items.filter(
    ({ state }) => state === STATES.failed || state === STATES.stopped,
  ).length
  const where = run.where ? `${run.where.branch || run.where.sha}: ` : ''
  const failed = bad ? SAID.failedFirst(bad) : ''
  const { did } = WORDS[run.kind]
  const total = SAID.total({ good: items.filter(isGood).length, all: items.length, did })
  document.title = `${where}${failed}${total}`
}

const freshSaid = ({ done, written }: Run) => {
  const age = now() - written
  if (done) return { text: `${COPY.nothingRuns}.`, isStale: false }
  if (age <= STALE_AFTER) return { text: COPY.live, isStale: false }
  return { text: SAID.nothingNew(span(age)), isStale: true }
}

const pastSaid = ({ started }: Run) => {
  const moment = started ?? 0
  return { text: SAID.pastRun({ day: dayWithin(moment), at: clock(moment) }), isStale: false }
}

const tick = () => {
  countUp()
  const fresh = byId(IDS.fresh)
  const run = shownRun()
  fresh.hidden = page.view === VIEWS.history
  if (!run) return
  const { text, isStale } = page.view === VIEWS.past ? pastSaid(run) : freshSaid(run)
  fresh.className = isStale ? 'stale' : ''
  // Written only when it changes: a screen reader says each change.
  if (fresh.textContent !== text) fresh.textContent = text
}

const draw = () => {
  const run = shownRun()
  if (!run || !itemsOf(run).length) return
  drawTitle(run)
  drawHero(run)
  drawTotals(run)
  drawControls({ run, isLive: page.view === VIEWS.live })
  drawShelves(run)
  drawTrouble(run)
  drawGithub(run)
  const item = itemsOf(run).find(({ id }) => id === page.opened)
  if (item) drawSheet({ item, kind: run.kind })
  tick()
}

const receive = (next: unknown) => {
  if (!isRun(next)) return
  // The page once was a file; a tab still open on it moves to the address with the buttons.
  if (!isServed && next.url) {
    location.replace(next.url + location.hash)
    return
  }
  if (page.live && page.live.page !== next.page) {
    location.reload()
    return
  }
  page.live = next
  drawWays()
  if (page.view === VIEWS.live) draw()
}

const receivePast = (id: unknown, run: unknown) => {
  if (page.view !== VIEWS.past || id !== page.pastId || !isRun(run)) return
  page.past = run
  draw()
}

const receiveRuns = (next: unknown) => {
  if (!isPastRuns(next)) return
  page.runs = next
  drawWays()
  if (page.view === VIEWS.history) drawHistory({ runs: next, kind: kindOf() })
}

// The files call these by name, since a page opened as a file can load nothing but a script.
Object.assign(window, { receive, receivePast, receiveRuns })

const bring = (file: string) => {
  const script = document.createElement('script')
  script.src = `${file}?${Date.now()}`
  script.addEventListener('load', () => script.remove())
  script.addEventListener('error', () => script.remove())
  document.head.append(script)
}

const bringLive = () => bring(FILES.live)
// A new run joins the history when the last one ends.
const bringRuns = () => bring(FILES.runs)

const route = () => {
  const next = readAddress()
  const isMoved = next.view !== page.view || next.pastId !== page.pastId
  Object.assign(page, next, isMoved && { past: null })
  document.querySelector('main')?.setAttribute('data-view', page.view)
  if (!page.opened && dialog(IDS.sheet).open) dialog(IDS.sheet).close()
  if (isMoved) scrollTo(0, 0)
  drawWays()
  if (page.view === VIEWS.history) {
    bringRuns()
    drawHistory({ runs: page.runs ?? [], kind: kindOf() })
  }
  if (page.view === VIEWS.past) bring(`history/${page.pastId}.js`)
  draw()
  tick()
}

// Opens a suite's tests, or closes them, and says so in the address.
const open = (suite: string | null) => {
  page.opened = suite
  history.replaceState(null, '', addressOf(page))
  if (suite) draw()
}

const useTheme = (theme: string) => {
  const root = document.documentElement
  if (theme === THEMES.system) delete root.dataset.theme
  else root.dataset.theme = theme
  // A browser that keeps nothing still shows the theme until the page closes.
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    return
  }
}

const startThemes = () => {
  const picked = document.documentElement.dataset.theme ?? THEMES.system
  document.querySelectorAll<HTMLInputElement>(`[name=${FIELDS.theme}]`).forEach((input) => {
    input.checked = input.value === picked
    input.addEventListener('change', () => useTheme(input.value))
  })
}

const onClick = ({ target }: MouseEvent) => {
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLElement>('[data-does]')
  if (button) {
    const { does, id } = button.dataset
    void press({ action: does ?? '', id: id ?? '', kind: kindOf(), redraw: draw })
    return
  }
  const opener = target.closest<HTMLElement>('[data-open]')
  if (opener) open(opener.dataset.open ?? null)
  else if (target === byId(IDS.sheet) || target === byId(IDS.close)) dialog(IDS.sheet).close()
}

startThemes()
document.addEventListener('click', onClick)
dialog(IDS.add).addEventListener('close', () => void addRun(kindOf()))
dialog(IDS.sheet).addEventListener('close', () => open(null))
window.addEventListener('hashchange', route)
route()
bringLive()
bringRuns()
setInterval(bringLive, EVERY.live)
setInterval(bringRuns, EVERY.runs)
setInterval(tick, EVERY.second)
