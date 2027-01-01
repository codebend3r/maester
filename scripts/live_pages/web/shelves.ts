import { COPY, SAID } from '@/copy'
import { byId, escape, fill, put, putOrHide, IDS } from '@/dom'
import { picture } from '@/devices'
import { KINDS, STATES, type Item, type Kind, type Run } from '@/model'
import { CACHE_SAID, itemsOf, statusOf, testsSaid, tone } from '@/status'

type Card = { id: string; item: Item; kind: Kind }
const drawCard = ({ id, item, kind }: Card) => {
  const card = byId(id)
  const state = tone(item)
  card.className = state
  const canOpen = kind === KINDS.e2e && item.state !== STATES.waiting
  const open = `<button class="open" type="button" data-open="${escape(item.id)}" aria-label="${SAID.seeTests(escape(item.title))}"></button>`
  put({ id, html: `<div class="stand"></div><div class="label"></div>${canOpen ? open : ''}` })
  const [stand, label] = card.children
  if (!stand || !label) return
  // Drawn again only for another state: a picture's own ids are new each time.
  const isDrawn = stand.firstElementChild?.classList.contains(state) ?? false
  if (!isDrawn) stand.innerHTML = picture({ item, state })
  fill({
    into: label,
    html: `<b>${escape(item.title)}</b><span>${statusOf({ item, kind })}</span>${testsSaid(item)}${CACHE_SAID[kind](item)}`,
  })
}

// The devices, on the shelves the run puts them on.
export const drawShelves = ({ shelves, kind }: Run) => {
  put({
    id: IDS.shelves,
    html: shelves
      .map(
        ({ title }, at) =>
          `<section class="shelf"><h2>${escape(title)}</h2><ul id="shelf-${at}"></ul></section>`,
      )
      .join(''),
  })
  shelves.forEach(({ items }, at) => {
    const cards = items.map((item) => ({ id: `card-${at}-${item.id}`, item, kind }))
    put({
      id: `shelf-${at}`,
      html: cards.map(({ id }) => `<li id="${escape(id)}"></li>`).join(''),
    })
    cards.forEach(drawCard)
  })
}

type Trouble = Partial<Pick<Item, 'state' | 'log' | 'lines'>> & { title: string }
const troubleBox = ({ title, state = STATES.failed, lines = [], log = '' }: Trouble) =>
  `<article class="${state}"><b>${escape(title)}</b><pre>${escape(lines.join('\n'))}</pre><p class="path">${SAID.log(escape(log))}</p></article>`

// The end of each log that says what went wrong.
export const drawTrouble = (run: Run) => {
  const wrong: readonly Trouble[] = [
    ...(run.prep && run.prep.failed ? [run.prep] : []),
    ...itemsOf(run).filter(({ lines }) => (lines?.length ?? 0) > 0),
  ]
  const isFlaky = wrong.every(({ state }) => state === STATES.flaky)
  const html = `<section class="trouble"><h2>${isFlaky ? COPY.troubleFlaky : COPY.trouble}</h2><div>${wrong.map(troubleBox).join('')}</div></section>`
  putOrHide({ id: IDS.trouble, html: wrong.length ? html : '' })
}
