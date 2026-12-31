import { COPY, SAID, TEST_NAMES } from '@/copy'
import { dialog, escape, put, putOrHide, tally, IDS } from '@/dom'
import { STATES, type Item, type Kind, type Test } from '@/model'
import { doneOf, statusOf, stepOf } from '@/status'
import { brief, since } from '@/time'

// The numbers are the page's own, in the order listed; no test is named by them.
type Numbered = Test & { number: number }
type Group = { title: string; tests: readonly Numbered[] }

const groupsOf = (tests: readonly Test[]): readonly Group[] => {
  const grouped = [...Map.groupBy(tests, ({ group }) => group)]
  const ordered = grouped.flatMap(([, held]) => held)
  const numbers = new Map(ordered.map((test, at) => [test, at + 1]))
  return grouped.map(([title, held]) => ({
    title,
    tests: held.map((test) => ({ ...test, number: numbers.get(test) ?? 0 })),
  }))
}

type ItemOfKind = { item: Item; kind: Kind }
const headOf = ({ item, kind }: ItemOfKind) => {
  const status =
    item.state === STATES.running
      ? SAID.runningFor(since(item.started))
      : `${statusOf({ item, kind })}.`
  return `<p>${status}${item.again ? ` ${COPY.secondTryNow}` : ''}</p>`
}

const totalsOf = (tests: readonly Numbered[]) => {
  if (!tests.length) return ''
  const states = tests.map(({ state }) => state)
  const track = states.map((state) => `<li class="${state}"></li>`).join('')
  return `<ol class="track" aria-hidden="true">${track}</ol><ul class="tally">${tally({ names: TEST_NAMES, states })}</ul>`
}

const paceOf = (tests: readonly Numbered[]) => {
  const timed = tests
    .flatMap(({ name, number, seconds }) =>
      seconds === undefined ? [] : { name, number, seconds },
    )
    .toSorted((one, other) => other.seconds - one.seconds)
  const [slowest] = timed
  if (!slowest || timed.length < 2) return ''
  const mean = timed.reduce((sum, { seconds }) => sum + seconds, 0) / timed.length
  return `<p>${SAID.pace({ mean: brief(mean), number: slowest.number, slowest: brief(slowest.seconds), name: escape(slowest.name) })}</p>`
}

// How the scripts of the Apple TV's suites end.
const APPLE_TV = ':tvos'

const betweenTests = (item: Item) => {
  if (doneOf(item)) return COPY.betweenTests
  return item.id.endsWith(APPLE_TV) ? COPY.appleTvTests : COPY.noTestYet
}

type Now = { title: string; name: string; note: string }
const nowBox = ({ title, name, note }: Now) =>
  `<div class="nowt running"><h3>${title}</h3><b>${escape(name)}</b>${note ? `<p>${escape(note)}</p>` : ''}</div>`

type Tested = { item: Item; tests: readonly Numbered[] }
const nowOf = ({ item, tests }: Tested) => {
  const running = tests.filter(({ state }) => state === STATES.running)
  if (running.length)
    return running
      .map(({ name, number, started, doing, group }) =>
        nowBox({
          title: SAID.testingNumber({ number, all: tests.length, time: since(started) }),
          name,
          note: doing || group,
        }),
      )
      .join('')
  if (item.state !== STATES.running) return ''
  return nowBox({
    title: COPY.rightNow,
    name: stepOf(item) || COPY.gettingReady,
    note: betweenTests(item),
  })
}

const UNTIMED: Partial<Record<Test['state'], string>> = {
  [STATES.waiting]: COPY.waiting,
  [STATES.skipped]: COPY.skipped,
  [STATES.ended]: COPY.finished,
}
const tookOf = ({ state, started, seconds }: Test) => {
  if (state === STATES.running) return since(started)
  return seconds === undefined ? (UNTIMED[state] ?? COPY.passed) : brief(seconds)
}

const rowOf = (test: Numbered) =>
  `<li class="${test.state}"><span class="number">${test.number}</span><span class="name">${escape(test.name)}</span><span class="took">${tookOf(test)}</span>${test.note ? `<span class="note">${escape(test.note)}</span>` : ''}</li>`

const groupBox = ({ title, tests }: Group) =>
  `<section class="pack"><h3>${escape(title || COPY.everyTest)}</h3><ul>${tests.map(rowOf).join('')}</ul></section>`

// One suite, test by test, over the page.
export const drawSheet = ({ item, kind }: ItemOfKind) => {
  const groups = groupsOf(item.tests ?? [])
  const tests = groups.flatMap((group) => group.tests)
  put({ id: IDS.sheetTitle, html: escape(item.title) })
  put({ id: IDS.sheetSum, html: headOf({ item, kind }) + totalsOf(tests) + paceOf(tests) })
  putOrHide({ id: IDS.sheetNow, html: nowOf({ item, tests }) })
  put({ id: IDS.sheetList, html: groups.map(groupBox).join('') })
  const sheet = dialog(IDS.sheet)
  if (sheet.open) return
  const root = document.documentElement
  // The page behind keeps its width while its scroll bar is gone.
  root.style.setProperty('--bar', `${window.innerWidth - root.clientWidth}px`)
  sheet.showModal()
  sheet.scrollTop = 0
}
