import { COPY, NOUNS, SAID, WORDS, list, plural } from '@/copy'
import { escape } from '@/dom'
import { STATES, WANTED, type Item, type Preparation, type Run, type State } from '@/model'
import { doneOf, itemsOf, stepOf, tone } from '@/status'
import { since, span } from '@/time'

// The page's first words, and the devices drawn beside them.
type Hero = { head: string; step: string; art: readonly Item[]; state: State }

const HALTED_HEADS: Partial<Record<State, string>> = {
  [STATES.paused]: COPY.runPaused,
  [STATES.canceled]: COPY.runCanceled,
}
// What is worth a picture once a run is over, the worst first.
const WORST = [STATES.failed, STATES.stopped, STATES.paused, STATES.canceled]

export const isGood = ({ state }: Pick<Item, 'state'>) =>
  state === STATES.passed || state === STATES.flaky

const overHead = (run: Run) => {
  const { thing, all } = WORDS[run.kind]
  const items = itemsOf(run)
  const failed = items.filter(({ state }) => state === STATES.failed).length
  if (items.every(isGood)) return all
  if (failed) return SAID.failed(plural({ count: failed, word: thing }))
  return HALTED_HEADS[run.halted ?? STATES.stopped] ?? COPY.runStopped
}

const overState = (run: Run): State => {
  const items = itemsOf(run)
  const isBad = items.some(({ state }) => state === STATES.failed)
  if (run.halted && !isBad) return run.halted
  if (isBad || items.some(({ state }) => state === STATES.stopped)) return STATES.failed
  return items.every(isGood) ? STATES.passed : STATES.waiting
}

const over = (run: Run): Hero => {
  const items = itemsOf(run)
  const good = items.filter(isGood)
  const worst = WORST.flatMap((state) => items.filter((item) => item.state === state))
  const took = run.started && run.ended ? SAID.inTime(span(run.ended - run.started)) : ''
  return {
    head: overHead(run),
    step: `${SAID.total({ good: good.length, all: items.length, did: WORDS[run.kind].did })}${took}.`,
    art: [...worst, ...good, ...items].slice(0, 1),
    state: overState(run),
  }
}

const progressOf = (item: Item) => {
  const test = item.tests?.find(({ state }) => state === STATES.running)
  const done = doneOf(item)
  const again = item.again ? `${COPY.secondTry} ` : ''
  const more = done ? `, ${SAID.testsDone({ done, all: item.tests?.length ?? 0 })}` : ''
  return `${again}${escape(test?.name ?? (stepOf(item) || COPY.underWay))}${more}, ${SAID.soFar(since(item.started))}`
}

type Going = { run: Run; running: readonly Item[]; first: Item }
const going = ({ run, running, first }: Going): Hero => ({
  head: `${WORDS[run.kind].doing} ${list(running.map(({ title }) => title))}`,
  step:
    running.length === 1
      ? progressOf(first)
      : running
          .map(({ title, started }) => SAID.forTime({ title: escape(title), time: since(started) }))
          .join(', '),
  art: running.slice(0, 2),
  state: tone(first),
})

const preparing = ({ title, step, started }: Preparation) => ({
  head: title,
  step: `${step ? escape(step) : COPY.gettingStarted}, ${SAID.soFar(since(started))}`,
})

const idle = ({ kind, queue = [] }: Run) => {
  const isHeld = queue.length > 0 && queue.every(({ wanted }) => wanted === WANTED.hold)
  if (!isHeld) return { head: WORDS[kind].idle, step: WORDS[kind].hint }
  const runs = plural({ count: queue.length, word: NOUNS.run })
  return { head: COPY.nothingRuns, step: `${runs} ${COPY.resumeOne}` }
}

export const heroOf = (run: Run): Hero => {
  const items = itemsOf(run)
  const art = items.slice(0, 1)
  if (run.prep && run.prep.failed)
    return {
      head: COPY.buildsBroken,
      step: SAID.brokeDown(escape(run.prep.title)),
      art,
      state: STATES.failed,
    }
  if (run.over) return over(run)
  const running = items.filter(({ state }) => state === STATES.running)
  if (running[0]) return going({ run, running, first: running[0] })
  if (run.prep) return { ...preparing(run.prep), art, state: STATES.waiting }
  if (!run.started) return { ...idle(run), art, state: STATES.waiting }
  const next = items.filter(({ state }) => state === STATES.waiting)
  const shown = [...next, ...items].slice(0, 1)
  return {
    head: COPY.next,
    step: '',
    art: shown,
    state: shown[0] ? tone(shown[0]) : STATES.waiting,
  }
}
