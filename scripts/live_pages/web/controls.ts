import { COPY, SAID, WORDS } from '@/copy'
import {
  byId,
  dialog,
  escape,
  inputs,
  putOrHide,
  sayWrong,
  ticked,
  IDS,
  FIELDS,
  START,
} from '@/dom'
import {
  PLACE_STATES,
  STATES,
  WANTED,
  isChoices,
  type Current,
  type Kind,
  type Place,
  type Run,
} from '@/model'
import { checkoutOf } from '@/status'
import { since } from '@/time'
import { isRecord } from '@shared/http/guards'
import { CONTENT_TYPES, HEADERS, HTTP_METHODS } from '@shared/http/http'

// What a button asks the server for (control.py), and `add`, which opens the dialog that asks.
const ACTIONS = {
  pause: 'pause',
  resume: 'resume',
  cancel: 'cancel',
  now: 'now',
  up: 'up',
  down: 'down',
  add: 'add',
} as const

// The server's addresses beside the page's own (serve.py), and the header only our page can send it.
const ROUTES = { do: 'do', choices: 'choices' } as const
const LIVE_HEADER = 'x-live'
const SERVED = 'http:'

const PATHS = {
  pause: 'M3 2h4v12H3zM9 2h4v12H9z',
  play: 'M4 2l10 6-10 6z',
  stop: 'M3 3h10v10H3z',
  up: 'M8 3l6 7H2z',
  down: 'M8 13L2 6h12z',
  next: 'M2 2l8 6-8 6zM11 2h3v12h-3z',
  add: 'M7 2h2v5h5v2H9v5H7V9H2V7h5z',
} as const

// How long a second press still cancels, and how long a button waits to see what came of it.
const PATIENCE = 4000
// The buttons need the server; the page opened as a file has none.
export const isServed = location.protocol === SERVED

const pressed: { sure: string | null; asking: ReadonlySet<string> } = {
  sure: null,
  asking: new Set(),
}

type Press = { action: string; id: string }
const keyOf = ({ action, id }: Press) => `${action}/${id}`

type Button = Press & {
  icon: keyof typeof PATHS
  name?: string
  label?: string
  look?: string
  isOff?: boolean
}
const button = ({ action, id, icon, name = '', label, look = '', isOff = false }: Button) => {
  const key = keyOf({ action, id })
  const isSure = pressed.sure === key
  const off = isOff || pressed.asking.has(key) ? ' disabled' : ''
  const said = label ? ` aria-label="${escape(label)}" title="${escape(label)}"` : ''
  return `<button class="act ${isSure ? 'sure' : look}" type="button" data-does="${action}" data-id="${escape(id)}"${off}${said}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${PATHS[icon]}"/></svg>${isSure ? COPY.pressAgain : name}</button>`
}

type Buttons = { current: Current; kind: Kind }
const runButtons = ({ current: { id, state, wanted }, kind }: Buttons) => {
  if (state === PLACE_STATES.stopping || wanted !== WANTED.run) {
    const doing = wanted === WANTED.cancel ? COPY.canceling : COPY.pausing
    return `<p role="status">${doing}, ${WORDS[kind].closing}</p>`
  }
  const look = `lead ${STATES.running}`
  return (
    button({ action: ACTIONS.pause, id, icon: 'pause', name: COPY.pause, look }) +
    button({ action: ACTIONS.cancel, id, icon: 'stop', name: COPY.cancelRun })
  )
}

type InLine = { place: Place; at: number; last: number }
const placeButtons = ({ place: { id, wanted, branch, sha }, at, last }: InLine) => {
  const who = branch || sha
  const resume = button({
    action: ACTIONS.resume,
    id,
    icon: 'play',
    name: COPY.resume,
    look: `lead ${STATES.passed}`,
  })
  const hold =
    button({ action: ACTIONS.pause, id, icon: 'pause', name: COPY.hold }) +
    button({ action: ACTIONS.now, id, icon: 'next', name: COPY.runNow })
  const moves =
    button({ action: ACTIONS.up, id, icon: 'up', label: SAID.moveUp(who), isOff: at === 0 }) +
    button({
      action: ACTIONS.down,
      id,
      icon: 'down',
      label: SAID.moveDown(who),
      isOff: at === last,
    })
  return `<div class="controls">${wanted === WANTED.hold ? resume : hold}${last ? moves : ''}${button({ action: ACTIONS.cancel, id, icon: 'stop', name: COPY.remove })}</div>`
}

export const flagsSaid = (flags: readonly string[]) =>
  flags.length ? SAID.withFlags(escape(flags.join(' '))) : ''

const placeRow = ({ place, at }: Omit<InLine, 'last'>) => {
  const isHeld = place.wanted === WANTED.hold
  const status = isHeld ? COPY.paused : `${COPY.waiting} ${since(place.asked)}`
  return `<li class="${isHeld ? STATES.paused : STATES.waiting}"><b>${at + 1}</b><span class="what"><span>${checkoutOf(place)}${flagsSaid(place.flags)}</span><span>${status}</span></span>`
}

type Drawn = { run: Run; isLive: boolean }
export const drawControls = ({ run, isLive }: Drawn) => {
  const canControl = isLive && isServed
  putOrHide({
    id: IDS.controls,
    html: canControl && run.current ? runButtons({ current: run.current, kind: run.kind }) : '',
  })
  const queue = run.queue ?? []
  const last = queue.length - 1
  const rows = queue.map((place, at) => {
    const row = { place, at, last }
    return `${placeRow(row)}${canControl ? placeButtons(row) : ''}</li>`
  })
  const waiting = rows.length
    ? `<ol>${rows.join('')}</ol>`
    : `<p class="none">${COPY.nothingWaits}</p>`
  const start = button({ action: ACTIONS.add, id: '', icon: 'add', name: COPY.startRun })
  const html = `<section class="queue"><div class="headed"><h2>${COPY.upNext}</h2>${canControl ? start : ''}</div>${waiting}</section>`
  putOrHide({ id: IDS.queue, html: rows.length || canControl ? html : '' })
}

// Asks the server for something, and shows what it says when that could not be done.
const tell = async (asked: Record<string, unknown>) => {
  try {
    const answer = await fetch(ROUTES.do, {
      method: HTTP_METHODS.post,
      headers: { [LIVE_HEADER]: '1', [HEADERS.contentType]: CONTENT_TYPES.json },
      body: JSON.stringify(asked),
    })
    if (!answer.ok) throw new Error(String(answer.status))
    const said: unknown = await answer.json()
    sayWrong(isRecord(said) && typeof said.wrong === 'string' ? said.wrong : '')
  } catch {
    sayWrong(COPY.noAnswer)
  }
}

const choices = async () => {
  try {
    const found: unknown = await (await fetch(ROUTES.choices)).json()
    return isChoices(found) ? found : null
  } catch {
    return null
  }
}

const openAdd = async (kind: Kind) => {
  const found = await choices()
  if (!found) {
    sayWrong(COPY.noAnswer)
    return
  }
  byId(IDS.addThings).textContent = WORDS[kind].things
  byId(IDS.addReplay).textContent = WORDS[kind].replay
  byId(IDS.addWhere).innerHTML = found.checkouts
    .map(
      ({ root, branch, sha, worktree }, at) =>
        `<label><input type="radio" name="${FIELDS.where}" value="${escape(root)}"${at ? '' : ' checked'}><span><b>${escape(branch || sha)}</b><small>${SAID.worktree(escape(worktree))}</small></span></label>`,
    )
    .join('')
  byId(IDS.addSuites).innerHTML = found.suites
    .map(
      ({ script, title }) =>
        `<label><input type="checkbox" name="${FIELDS.suite}" value="${escape(script)}" checked><span>${escape(title)}</span></label>`,
    )
    .join('')
  dialog(IDS.add).returnValue = ''
  dialog(IDS.add).showModal()
}

// What the dialog was closed with: a run of every suite, or of those still ticked.
export const addRun = async (kind: Kind) => {
  const inside = dialog(IDS.add)
  if (inside.returnValue !== START) return
  const suites = { inside, name: FIELDS.suite }
  const scripts = ticked(suites)
  if (!scripts.length) {
    sayWrong(WORDS[kind].none)
    return
  }
  const isEvery = scripts.length === inputs(suites).length
  const [root] = ticked({ inside, name: FIELDS.where })
  await tell({ action: ACTIONS.add, root, scripts: isEvery ? [] : scripts })
}

type Pressed = Press & { kind: Kind; redraw: () => void }
export const press = async ({ action, id, kind, redraw }: Pressed) => {
  if (action === ACTIONS.add) {
    await openAdd(kind)
    return
  }
  const key = keyOf({ action, id })
  // Canceling asks for a second press: the button itself says so for a few seconds.
  if (action === ACTIONS.cancel && pressed.sure !== key) {
    pressed.sure = key
    redraw()
    setTimeout(() => {
      if (pressed.sure !== key) return
      pressed.sure = null
      redraw()
    }, PATIENCE)
    return
  }
  pressed.sure = null
  pressed.asking = new Set([...pressed.asking, key])
  redraw()
  await tell({ action, id })
  // The next reading of the run shows what came of it.
  setTimeout(() => {
    pressed.asking = new Set([...pressed.asking].filter((one) => one !== key))
    redraw()
  }, PATIENCE)
}
