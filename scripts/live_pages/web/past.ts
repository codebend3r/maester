import { VIEWS, addressOf } from '@/address'
import { COPY, ITEM_NAMES, NOUNS, SAID, WORDS, list, plural } from '@/copy'
import { flagsSaid } from '@/controls'
import { escape, put, IDS } from '@/dom'
import { STATES, type Kind, type PastRun, type State } from '@/model'
import { checkoutOf, tone } from '@/status'
import { clock, dayOf, span } from '@/time'

type Told = { state: State; said: string }

const CUT: ReadonlySet<State> = new Set([
  STATES.stopped,
  STATES.paused,
  STATES.canceled,
  STATES.waiting,
])
const HALTED: Partial<Record<State, string>> = {
  [STATES.paused]: COPY.paused,
  [STATES.canceled]: COPY.canceled,
}

type OfKind = { run: PastRun; kind: Kind }
type Named = { suites: PastRun['suites']; kind: Kind }
const names = ({ suites, kind }: Named) =>
  suites.length > 3
    ? plural({ count: suites.length, word: WORDS[kind].thing })
    : list(suites.map(({ title }) => title))

// How a run that is over went, in a few words.
const tell = ({ run: { suites, halted }, kind }: OfKind): Told => {
  const failed = suites.filter(({ state }) => state === STATES.failed)
  const isCut = suites.some(({ state }) => CUT.has(state))
  const twice = suites.filter(({ state }) => state === STATES.flaky)
  if (failed.length)
    return {
      state: STATES.failed,
      said: isCut
        ? SAID.thenStopped(SAID.failed(names({ suites: failed, kind })))
        : SAID.failed(names({ suites: failed, kind })),
    }
  if (isCut) {
    const state = halted ?? STATES.stopped
    return { state, said: HALTED[state] ?? COPY.stopped }
  }
  if (twice.length)
    return { state: STATES.flaky, said: SAID.passedOnRetry(names({ suites: twice, kind })) }
  const [only, ...others] = suites
  const said =
    only && !others.length ? SAID.one({ title: only.title, did: WORDS[kind].did }) : WORDS[kind].all
  return { state: STATES.passed, said }
}

const GOOD: ReadonlySet<State> = new Set([STATES.passed, STATES.flaky])
const goodOf = ({ suites }: PastRun) => suites.filter(({ state }) => GOOD.has(state)).length

type ToldRun = OfKind & { told: Told }
const rowOf = ({ run, kind, told: { state, said } }: ToldRun) => {
  const where = run.where ? checkoutOf(run.where) : COPY.branchUnknown
  const track = run.suites.map(
    (suite) => `<li class="${tone(suite)}" title="${escape(suite.title)}"></li>`,
  )
  const { thing, did } = WORDS[kind]
  const things = plural({ count: run.suites.length, word: thing })
  const passed = SAID.goodOf({ good: goodOf(run), things, did })
  const address = addressOf({ view: VIEWS.past, pastId: run.id, opened: null })
  return `<li><a class="run ${state}" href="${escape(address)}"><time>${clock(run.started)}</time><span class="what"><b>${escape(said)}</b><span>${where}${flagsSaid(run.flags)}. ${passed}</span></span><ol class="track" aria-hidden="true">${track.join('')}</ol><span class="took">${span(run.ended - run.started)}</span></a></li>`
}

type Totals = { told: readonly ToldRun[]; kind: Kind }
const totalOf = ({ told, kind }: Totals) => {
  const failed = told.filter(({ told: { state } }) => state === STATES.failed).length
  const passed = told.filter(({ told: { state } }) => GOOD.has(state)).length
  const totals = [
    { count: passed, word: ITEM_NAMES[STATES.passed] },
    { count: failed, word: ITEM_NAMES[STATES.failed] },
    { count: told.length - passed - failed, word: COPY.notFinished },
  ]
  const said = totals.filter(({ count }) => count).map(({ count, word }) => `${count} ${word}`)
  return SAID.runsSoFar({
    runs: plural({ count: told.length, word: NOUNS.run }),
    totals: list(said),
    thing: WORDS[kind].thing,
  })
}

// Every run that is over, by the day it began.
type History = { runs: readonly PastRun[]; kind: Kind }
export const drawHistory = ({ runs, kind }: History) => {
  document.title = WORDS[kind].history
  const told = runs.map((run) => ({ run, kind, told: tell({ run, kind }) }))
  const days = [...Map.groupBy(told, ({ run }) => dayOf(run.started))].map(
    ([day, held]) =>
      `<section class="day"><h2>${escape(day)}</h2><ol>${held.map(rowOf).join('')}</ol></section>`,
  )
  put({
    id: IDS.past,
    html: `<div class="past"><header><h1>${COPY.history}</h1><p>${told.length ? totalOf({ told, kind }) : COPY.historyEmpty}</p></header>${days.join('')}</div>`,
  })
}
