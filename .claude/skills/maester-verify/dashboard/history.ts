import { copyFileSync, mkdirSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { checksOf } from '@/checks'
import {
  CALLS,
  STATES,
  isPastRuns,
  resultOf,
  type Call,
  type PastRun,
  type Snapshot,
} from '@/model'

/**
 * Every run that is over, kept for the page: one file a run, exactly as the page
 * last drew it, and an index of them all. Both are scripts that call the page,
 * as the data of the run going on is.
 */

type Told = { file: string; call: Call; held: readonly unknown[] }
// Written whole and then moved in place, so the page never reads half of it.
export const tell = async ({ file, call, held }: Told) => {
  const words = held.map((one) => JSON.stringify(one)).join(', ')
  await Bun.write(`${file}.new`, `${call}(${words})\n`)
  renameSync(`${file}.new`, file)
}

const runsIn = async (index: string): Promise<readonly PastRun[]> => {
  const file = Bun.file(index)
  if (!(await file.exists())) return []
  const text = await file.text()
  const runs: unknown = JSON.parse(text.slice(text.indexOf('(') + 1, text.lastIndexOf(')')))
  // Stops here instead of writing an index without the runs it could not read.
  if (!isPastRuns(runs)) throw new Error(`The history's index is not one: ${index}`)
  return runs
}

type Kept = { folder: string; snapshot: Snapshot }
export const keep = async ({ folder, snapshot }: Kept) => {
  const { id, where, args, startedAt, endedAt, tasks } = snapshot
  if (startedAt === null || endedAt === null) return
  mkdirSync(folder, { recursive: true })
  const state = resultOf(tasks)
  // The next run writes over the log, and only a failure's is read again.
  const log = state === STATES.failed ? join(folder, `${id}.log`) : snapshot.log
  if (log !== snapshot.log) copyFileSync(snapshot.log, log)
  await tell({
    file: join(folder, `${id}.js`),
    call: CALLS.past,
    held: [{ ...snapshot, log }],
  })
  const summary = {
    id,
    where,
    args,
    state,
    startedAt,
    endedAt,
    tasks: tasks.length,
    hits: tasks.filter((task) => task.state === STATES.restored).length,
    checks: checksOf(tasks).map((check) => ({ title: check.title, state: check.state })),
  } satisfies PastRun
  const index = join(folder, 'index.js')
  const others = (await runsIn(index)).filter((run) => run.id !== id)
  const runs = [summary, ...others].toSorted((one, other) => other.startedAt - one.startedAt)
  await tell({ file: index, call: CALLS.runs, held: [runs] })
}
