import { mkdirSync, renameSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { checksOf } from '@/checks'
import { PHASES, STATES, isDone, type Snapshot, type Task } from '@/model'
import {
  hasOtherRun,
  headingOf,
  isSummary,
  looksFailed,
  plain,
  runningIn,
  statOf,
  tasksOfGraph,
  timingsOf,
} from '@/nx'

/**
 * Runs `bun verify` and keeps its page up to date, once a second. No server and no
 * port: the page is one file that reads the data file beside it.
 *
 *   bun .claude/skills/maester-verify/dashboard/run.ts               every check
 *   bun .claude/skills/maester-verify/dashboard/run.ts --no-open     without opening the page
 *   bun .claude/skills/maester-verify/dashboard/run.ts -p @raven/web the checks of one project
 *
 * Anything else goes to `bun verify` as it is. Exits with its exit code.
 */

const NO_OPEN = '--no-open'
const EVERY_MS = 1000
const LINES_KEPT = 40

const words = Bun.argv.slice(2)
const verifyArgs = words.filter((word) => word !== NO_OPEN)

const CHECKOUT = resolve(import.meta.dir, '../../../..')
// Beside the builds' and the end to end suites' pages.
const FOLDER = join(homedir(), '.claude', 'live-pages', 'verify')
const PAGE = join(FOLDER, 'index.html')
const DATA = join(FOLDER, 'data.js')
const LOG = join(FOLDER, 'verify.log')
const GRAPH = join(tmpdir(), `maester-verify-${process.pid}-graph.json`)
const PROFILE = join(tmpdir(), `maester-verify-${process.pid}-profile.json`)

const say = (text: string) => process.stdout.write(`${text}\n`)

const outputOf = async (command: string[]) => {
  const child = Bun.spawn(command, { cwd: CHECKOUT, stdout: 'pipe', stderr: 'pipe' })
  const [output, errors, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  return { output, errors, code }
}

// With each process's environment, where Nx names the task it runs for.
const processes = async () => (await outputOf(['ps', '-axEww', '-o', 'pid=,ppid=,command='])).output

type Run = Omit<Snapshot, 'writtenAt' | 'log' | 'checkout'>
const run: Run = { phase: PHASES.queued, design: '', startedAt: null, endedAt: null, tasks: [] }

type Change = { id: string; next: Partial<Task> }
const change = ({ id, next }: Change) => {
  run.tasks = run.tasks.map((task) => (task.id === id ? { ...task, ...next } : task))
}

const write = async () => {
  const snapshot = {
    ...run,
    checkout: basename(CHECKOUT),
    writtenAt: Date.now(),
    log: LOG,
  } satisfies Snapshot
  // Written whole and then moved in place, so the page never reads half of it.
  await Bun.write(`${DATA}.new`, `receive(${JSON.stringify(snapshot)})\n`)
  renameSync(`${DATA}.new`, DATA)
}

const buildPage = async () => {
  const { errors, code } = await outputOf([
    'bun',
    'build',
    '--compile',
    '--target=browser',
    join(import.meta.dir, 'index.html'),
    `--outdir=${FOLDER}`,
  ])
  if (code !== 0) throw new Error(`The page did not build: ${errors}`)
  run.design = Bun.hash(await Bun.file(PAGE).text()).toString()
}

const readGraph = async () => {
  const { output, errors, code } = await outputOf([
    'bun',
    'verify',
    ...verifyArgs,
    `--graph=${GRAPH}`,
  ])
  if (code !== 0) throw new Error(`Nx could not list the checks: ${output}${errors}`)
  run.tasks = tasksOfGraph(await Bun.file(GRAPH).json())
}

const isBusy = async () => hasOtherRun({ processes: await processes(), checkout: CHECKOUT })

const waitForTurn = async (): Promise<void> => {
  if (!(await isBusy())) return
  await Bun.sleep(EVERY_MS)
  await waitForTurn()
}

type Printed = { id: string; isRestored: boolean; lines: readonly string[] }

// A task Nx has just printed, which it does when the task ends.
const finish = ({ id, isRestored, lines }: Printed) => {
  const task = run.tasks.find((one) => one.id === id)
  if (!task || isDone(task)) return
  const now = Date.now()
  const isFailed = !isRestored && looksFailed(lines)
  const ran = isFailed ? STATES.failed : STATES.passed
  const startedAt = task.startedAt ?? now
  change({
    id,
    next: {
      state: isRestored ? STATES.restored : ran,
      startedAt,
      seconds: isRestored ? 0 : (now - startedAt) / 1000,
      stat: statOf(lines),
      lines: isFailed ? lines.filter(Boolean).slice(-LINES_KEPT) : [],
    },
  })
}

const reading: { printed: Printed | null; rest: string } = { printed: null, rest: '' }

const flush = () => {
  if (reading.printed) finish(reading.printed)
  reading.printed = null
}

const takeLine = (raw: string) => {
  const line = plain(raw)
  const heading = headingOf(line)
  if (heading && run.tasks.some(({ id }) => id === heading.id)) {
    flush()
    reading.printed = { ...heading, lines: [] }
    return
  }
  if (isSummary(line)) {
    flush()
    return
  }
  if (reading.printed)
    reading.printed = { ...reading.printed, lines: [...reading.printed.lines, line] }
}

const follow = async (stream: ReadableStream<Uint8Array>) => {
  const log = Bun.file(LOG).writer()
  const decoder = new TextDecoder()
  await stream.pipeTo(
    new WritableStream<Uint8Array>({
      write(chunk) {
        log.write(chunk)
        const lines = `${reading.rest}${decoder.decode(chunk, { stream: true })}`.split('\n')
        reading.rest = lines.pop() ?? ''
        lines.forEach(takeLine)
      },
      async close() {
        takeLine(reading.rest)
        flush()
        await log.end()
      },
    }),
  )
}

const markRunning = async (root: number) => {
  const running = runningIn({ processes: await processes(), root })
  run.tasks
    .filter(({ id, state }) => state === STATES.waiting && running.has(id))
    .forEach(({ id }) => change({ id, next: { state: STATES.running, startedAt: Date.now() } }))
}

const settle = async () => {
  const profile = Bun.file(PROFILE)
  const timings = (await profile.exists()) ? timingsOf(await profile.json()) : []
  timings.forEach(({ id, state, startedAt, seconds }) =>
    change({ id, next: { state, startedAt, seconds } }),
  )
  run.tasks = run.tasks.map((task) =>
    isDone(task) ? task : { ...task, state: STATES.skipped, startedAt: null, seconds: null },
  )
}

const verify = async () => {
  const child = Bun.spawn(['bun', 'verify', ...verifyArgs, '--outputStyle=static'], {
    cwd: CHECKOUT,
    env: { ...process.env, NX_PROFILE: PROFILE },
    stdout: 'pipe',
    stderr: 'inherit',
  })
  // Nx has to end its tasks itself: one killed outright leaves locks every later run hangs on.
  const stop = () => child.kill('SIGINT')
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  const watch = async (): Promise<void> => {
    if (child.exitCode !== null) return
    await markRunning(child.pid)
    await write()
    await Bun.sleep(EVERY_MS)
    await watch()
  }
  await Promise.all([follow(child.stdout), watch()])
  return child.exited
}

const RESULTS = {
  [STATES.waiting]: 'Did not run',
  [STATES.running]: 'Stopped',
  [STATES.passed]: 'Passed',
  [STATES.restored]: 'Passed',
  [STATES.failed]: 'FAILED',
  [STATES.skipped]: 'Did not run',
} as const

const report = (code: number) => {
  const rows = checksOf(run.tasks).map(({ title, state, tasks, hits, seconds }) => {
    const time = state === STATES.restored ? 'cached' : `${(seconds ?? 0).toFixed(1)}s`
    return `| ${title} | ${RESULTS[state]} | ${tasks.length} | ${hits} | ${time} |`
  })
  say(
    ['| Check | Result | Tasks | From cache | Time |', '| - | - | - | - | - |', ...rows].join('\n'),
  )
  run.tasks
    .filter(({ state }) => state === STATES.failed)
    .forEach(({ id, lines }) => say(`\nFAILED ${id}\n${lines.join('\n')}`))
  const seconds = ((run.endedAt ?? 0) - (run.startedAt ?? 0)) / 1000
  say(`\nbun verify exited ${code} after ${seconds.toFixed(1)}s\nPage: ${PAGE}\nLog: ${LOG}`)
}

const openPage = async () => {
  const { code } = await outputOf(['open', '-a', 'Zen', PAGE])
  if (code !== 0) await outputOf(['open', PAGE])
}

const main = async () => {
  mkdirSync(FOLDER, { recursive: true })
  await buildPage()
  await readGraph()
  await write()
  if (!words.includes(NO_OPEN)) await openPage()
  if (await isBusy())
    say('Another Nx run is going in this checkout. The checks start when it ends.')
  await waitForTurn()
  run.phase = PHASES.running
  run.startedAt = Date.now()
  const code = await verify()
  await settle()
  run.phase = PHASES.over
  run.endedAt = Date.now()
  await write()
  report(code)
  return code
}

process.exit(await main())
