import { mkdirSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { checksOf } from '@/checks'
import { keep, tell } from '@/history'
import { CALLS, PHASES, STATES, isDone, type Snapshot, type Task } from '@/model'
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
  whereOf,
} from '@/nx'

/**
 * Runs `bun verify` and keeps its page up to date, once a second. The live pages' own
 * server (`scripts/live_pages/serve.py`) serves it at http://localhost:4488/verify/.
 *
 *   bun .claude/skills/maester-verify/dashboard/run.ts               every check
 *   bun .claude/skills/maester-verify/dashboard/run.ts --no-open     without opening the page
 *   bun .claude/skills/maester-verify/dashboard/run.ts --now         beside another Nx run
 *   bun .claude/skills/maester-verify/dashboard/run.ts -p @raven/web the checks of one project
 *
 * Anything else goes to `bun verify` as it is. Exits with its exit code.
 */

const NO_OPEN = '--no-open'
const NOW = '--now'
const OWN_WORDS = new Set([NO_OPEN, NOW])
const HOME_VARIABLE = 'LIVE_PAGES_HOME'
const PAGE_NAME = 'verify'
const EVERY_MS = 1000
const LINES_KEPT = 40

const words = Bun.argv.slice(2)
const verifyArgs = words.filter((word) => !OWN_WORDS.has(word))

const CHECKOUT = resolve(import.meta.dir, '../../../..')
const SERVER = join(CHECKOUT, 'scripts', 'live_pages', 'serve.py')
// Beside the builds' and the end to end suites' pages.
const PAGES = process.env[HOME_VARIABLE] ?? join(homedir(), '.claude', 'live-pages')
const FOLDER = join(PAGES, PAGE_NAME)
const PAGE = join(FOLDER, 'index.html')
const DATA = join(FOLDER, 'data.js')
const LOG = join(FOLDER, 'verify.log')
const HISTORY = join(FOLDER, 'history')
const ID = `verify-${Date.now()}`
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

const readWhere = async () => {
  const { output, errors, code } = await outputOf([
    'git',
    // The checks' own git commands may want the index's lock.
    '--no-optional-locks',
    'status',
    '--porcelain=v2',
    '--branch',
  ])
  if (code !== 0) throw new Error(`git could not name the branch: ${errors}`)
  return whereOf({ status: output, worktree: basename(CHECKOUT) })
}

type Run = Omit<Snapshot, 'id' | 'args' | 'writtenAt' | 'log'>
const run: Run = {
  phase: PHASES.queued,
  where: await readWhere(),
  design: '',
  startedAt: null,
  endedAt: null,
  tasks: [],
}

type Change = { id: string; next: Partial<Task> }
const change = ({ id, next }: Change) => {
  run.tasks = run.tasks.map((task) => (task.id === id ? { ...task, ...next } : task))
}

const snapshotNow = (): Snapshot => ({
  ...run,
  id: ID,
  args: verifyArgs,
  writtenAt: Date.now(),
  log: LOG,
})

const write = () => tell({ file: DATA, call: CALLS.live, held: [snapshotNow()] })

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

// The end of what each task printed: some failures show only in Nx's own times, once the run is over.
const endings = new Map<string, readonly string[]>()

type Printed = { id: string; isRestored: boolean; lines: readonly string[] }

// A task Nx has just printed, which it does when the task ends.
const finish = ({ id, isRestored, lines }: Printed) => {
  const task = run.tasks.find((one) => one.id === id)
  if (!task || isDone(task)) return
  const now = Date.now()
  const ending = lines.filter(Boolean).slice(-LINES_KEPT)
  endings.set(id, ending)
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
      lines: isFailed ? ending : [],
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
    change({
      id,
      next: {
        state,
        startedAt,
        seconds,
        lines: state === STATES.failed ? (endings.get(id) ?? []) : [],
      },
    }),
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
    // A branch made or renamed while the checks run is the one they run on.
    run.where = await readWhere()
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

type Report = { code: number; address: string }
const report = ({ code, address }: Report) => {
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
  say(`\nbun verify exited ${code} after ${seconds.toFixed(1)}s\nPage: ${address}\nLog: ${LOG}`)
}

// The page's address on the live pages' server, started if need be; its file when that fails.
const servePage = async () => {
  const { output, errors, code } = await outputOf(['python3', SERVER, 'ensure'])
  if (code === 0) return `${output.trim()}/${PAGE_NAME}/`
  say(`The page is not on localhost: ${output}${errors}`.trim())
  return PAGE
}

const openPage = async (address: string) => {
  const { code } = await outputOf(['open', '-a', 'Zen', address])
  if (code !== 0) await outputOf(['open', address])
}

const main = async () => {
  mkdirSync(FOLDER, { recursive: true })
  await buildPage()
  await readGraph()
  await write()
  const address = await servePage()
  say(`Page: ${address}`)
  if (!words.includes(NO_OPEN)) await openPage(address)
  if (!words.includes(NOW)) {
    if (await isBusy())
      say('Another Nx run is going in this checkout. The checks start when it ends.')
    await waitForTurn()
  }
  run.where = await readWhere()
  run.phase = PHASES.running
  run.startedAt = Date.now()
  const code = await verify()
  await settle()
  run.phase = PHASES.over
  run.endedAt = Date.now()
  await write()
  await keep({ folder: HISTORY, snapshot: snapshotNow() })
  report({ code, address })
  return code
}

process.exit(await main())
