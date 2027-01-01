import { runLink } from '@/address'
import { escaped, exact, plural } from '@/dom'
import { STATES, type PastRun, type State, type Where } from '@/model'

// The history: every run that is over, the newest first, and the words for where a run ran.

export const PAST_COPY = {
  history: 'History',
  empty: 'Every run is kept here once it is over.',
  hint: 'Open one to see how each check went.',
  soFar: 'so far',
  run: 'run',
  task: 'task',
  took: 'in',
  only: 'Only',
  at: 'at',
  changed: 'with uncommitted changes',
  fromCache: 'from the cache',
  startedOn: 'This run started on',
} as const

const RESULT_NAMES = {
  [STATES.passed]: 'Passed',
  [STATES.restored]: 'Passed',
  [STATES.failed]: 'Failed',
  [STATES.skipped]: 'Stopped early',
  [STATES.waiting]: 'Stopped early',
  [STATES.running]: 'Stopped early',
} as const satisfies Record<State, string>

const moment = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })
export const momentOf = (at: number) => moment.format(at)

// A fork in a road: the sign git's own tools give a branch.
const BRANCH_SIGN =
  '<svg class="sign" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8v8M7 8a2.5 2.5 0 1 0-.1 0M7 21a2.5 2.5 0 1 0-.1 0M17 8a2.5 2.5 0 1 0-.1 0M17 8c0 5-10 3-10 8"/></svg>'

const placeOf = ({ worktree, commit, isChanged }: Where) =>
  `${worktree} ${PAST_COPY.at} ${commit}${isChanged ? `, ${PAST_COPY.changed}` : ''}`

const onlyOf = (args: readonly string[]) =>
  args.length ? `. ${PAST_COPY.only} ${args.join(' ')}` : ''

type Ran = Pick<PastRun, 'where' | 'args'>
export const whereHtml = ({ where, args }: Ran) =>
  `${BRANCH_SIGN}<span><b>${escaped(where.branch)}</b> <span class="place">${escaped(`${placeOf(where)}${onlyOf(args)}`)}</span></span>`

const entryHtml = ({
  id,
  where,
  args,
  state,
  startedAt,
  endedAt,
  tasks,
  hits,
  checks,
}: PastRun) => {
  const track = checks
    .map((check) => `<span class="${check.state}" title="${escaped(check.title)}"></span>`)
    .join('')
  const counts = `${plural({ count: tasks, word: PAST_COPY.task })}, ${hits} ${PAST_COPY.fromCache}`
  return `<li><a class="entry ${state}" href="${runLink(id)}"><b class="entry-branch">${escaped(where.branch)}</b><span class="entry-result">${RESULT_NAMES[state]} ${PAST_COPY.took} ${exact((endedAt - startedAt) / 1000)}</span><span class="entry-place">${escaped(`${placeOf(where)}${onlyOf(args)}`)}</span><span class="entry-when">${momentOf(startedAt)}</span><span class="entry-track" aria-hidden="true">${track}</span><span class="entry-counts">${counts}</span></a></li>`
}

export const historyHtml = (runs: readonly PastRun[]) => {
  const intro = runs.length
    ? `${plural({ count: runs.length, word: PAST_COPY.run })} ${PAST_COPY.soFar}. ${PAST_COPY.hint}`
    : PAST_COPY.empty
  return `<h1 class="headline">${PAST_COPY.history}</h1><p class="step">${intro}</p><ol class="entries">${runs.map(entryHtml).join('')}</ol>`
}
