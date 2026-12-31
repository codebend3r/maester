// The parts of index.html the script fills or listens to, by id.
export const IDS = {
  add: 'add',
  addReplay: 'add-replay',
  addSuites: 'add-suites',
  addThings: 'add-things',
  addWhere: 'add-where',
  art: 'art',
  close: 'close',
  controls: 'controls',
  fresh: 'fresh',
  github: 'github',
  headline: 'headline',
  hero: 'hero',
  nx: 'nx',
  past: 'past',
  queue: 'queue',
  sheet: 'sheet',
  sheetList: 'sheet-list',
  sheetNow: 'sheet-now',
  sheetSum: 'sheet-sum',
  sheetTitle: 'sheet-title',
  shelves: 'shelves',
  step: 'step',
  tally: 'tally',
  track: 'track',
  trouble: 'trouble',
  ways: 'ways',
  where: 'where',
  wrong: 'wrong',
} as const

// The names of its inputs, and what the dialog that starts a run closes with when it should.
export const FIELDS = { suite: 'suite', theme: 'theme', where: 'where' } as const
export const START = 'start'

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
export const escape = (text: string) => text.replace(/[&<>"]/g, (one) => ESCAPES[one] ?? one)

export const byId = (id: string) => {
  const found = document.getElementById(id)
  if (!found) throw new Error(`The page has no #${id}`)
  return found
}

export const dialog = (id: string) => {
  const found = byId(id)
  if (!(found instanceof HTMLDialogElement)) throw new Error(`#${id} is no dialog`)
  return found
}

// The values of a dialog's ticked boxes and dots by that name.
type Ticked = { inside: HTMLElement; name: string }
export const inputs = ({ inside, name }: Ticked) =>
  [...inside.querySelectorAll('input')].filter((input) => input.name === name)
export const ticked = (from: Ticked) =>
  inputs(from)
    .filter(({ checked }) => checked)
    .map(({ value }) => value)

type Put = { into: Element; html: string }
const held = new WeakMap<Element, string>()
// Writes only what changed, so a light in motion is never cut short.
export const fill = ({ into, html }: Put) => {
  if (held.get(into) === html) return
  held.set(into, html)
  into.innerHTML = html
}

type PutById = { id: string; html: string }
export const put = ({ id, html }: PutById) => fill({ into: byId(id), html })

// As `put`, for a part the page does without while it has nothing to say.
export const putOrHide = ({ id, html }: PutById) => {
  put({ id, html })
  byId(id).hidden = !html
}

export const sayWrong = (text: string) => {
  byId(IDS.wrong).textContent = text
  byId(IDS.wrong).hidden = !text
}

type Tallied = { names: Record<string, string>; states: readonly string[] }
// How many are in each state, in the order the names are given.
export const tally = ({ names, states }: Tallied) =>
  Object.entries(names)
    .map(([state, name]) => ({ state, name, count: states.filter((one) => one === state).length }))
    .filter(({ count }) => count)
    .map(
      ({ state, name, count }) => `<li class="${state}"><span><b>${count}</b> ${name}</span></li>`,
    )
    .join('')
