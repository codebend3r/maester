/**
 * Reads what Nx says about a run: the tasks it is about to run, the ones running
 * now, each one as it ends, and the exact times once the run is over.
 */

import { isRecord } from '@shared/http/guards'
import { STATES, UNITS, type Stat, type State, type Task, type Where } from '@/model'

const ESCAPE = String.fromCharCode(27)
const ANSI = new RegExp(`${ESCAPE}\\[[0-9;?]*[A-Za-z]`, 'g')
export const plain = (text: string) => text.replace(ANSI, '').trimEnd()

// The graph `nx run-many --graph=<file>` writes: every task of the run, the ones they need included.
export const tasksOfGraph = (graph: unknown): readonly Task[] => {
  if (!isRecord(graph) || !isRecord(graph.tasks) || !isRecord(graph.tasks.tasks))
    throw new Error('Nx wrote a task graph in a form this skill does not know')
  return Object.entries(graph.tasks.tasks).flatMap(([id, task]) => {
    if (!isRecord(task) || !isRecord(task.target)) return []
    const { project, target } = task.target
    if (typeof project !== 'string' || typeof target !== 'string') return []
    const state = STATES.waiting
    return [{ id, project, target, state, startedAt: null, seconds: null, stat: null, lines: [] }]
  })
}

// `> nx run @raven/web:"lint:ts"  [local cache]`, the line above everything a task printed.
const HEADING = /^> nx run (\S+)(?:\s+\[(.+)\])?$/
// Where the tasks end and Nx sums the run up.
const SUMMARY = /^\s*NX\s{3}\S|^Performance Profile:/

type Heading = { id: string; isRestored: boolean }

export const headingOf = (line: string): Heading | null => {
  const found = line.match(HEADING)
  if (!found) return null
  return { id: (found[1] ?? '').replaceAll('"', ''), isRestored: !!found[2] }
}

export const isSummary = (line: string) => SUMMARY.test(line)

// Nx prints no result beside a task that ran, but whatever ran it says how it ended.
const FAILURE = /exited with (?:code [1-9]\d*|non-zero)/
export const looksFailed = (lines: readonly string[]) => lines.some((line) => FAILURE.test(line))

const COUNTS = [
  // bun test
  { pattern: /^\D*Ran ([\d,]+) tests? across/, unit: UNITS.tests },
  // jest, which counts the skipped ones in its total
  { pattern: /Tests:\s+.*?([\d,]+) passed/, unit: UNITS.tests },
  // vitest
  { pattern: /^\D*Tests\s{2}.*?([\d,]+) passed/, unit: UNITS.tests },
  // pytest
  { pattern: /(?:^|\s)([\d,]+) passed.* in [\d.]+s/, unit: UNITS.tests },
  // oxfmt
  { pattern: /Finished in \S+ on ([\d,]+) files/, unit: UNITS.files },
  // tooling/web/check-dead-css.ts
  { pattern: /checked ([\d,]+) classes/, unit: UNITS.classes },
] as const

export const statOf = (lines: readonly string[]): Stat | null => {
  const counted = lines.flatMap((line) => {
    const rule = COUNTS.find(({ pattern }) => pattern.test(line))
    const count = Number(line.match(rule?.pattern ?? /$^/)?.[1]?.replaceAll(',', ''))
    return rule && Number.isFinite(count) ? [{ count, unit: rule.unit }] : []
  })
  const [first] = counted
  if (!first) return null
  return {
    unit: first.unit,
    count: counted
      .filter(({ unit }) => unit === first.unit)
      .reduce((total, { count }) => total + count, 0),
  }
}

const PROCESS = /^\s*(\d+)\s+(\d+)\s+(.*)$/
// What Nx sets for every task's process, and so for all that the task starts.
const PROJECT = /\sNX_TASK_TARGET_PROJECT=(\S+)/
const TARGET = /\sNX_TASK_TARGET_TARGET=(\S+)/

type Listed = { pid: number; parent: number; text: string }
type Lineage = { pid: number; root: number; parents: ReadonlyMap<number, number> }

const isUnder = ({ pid, root, parents }: Lineage): boolean => {
  if (pid === root) return true
  const parent = parents.get(pid)
  return parent !== undefined && parent > 1 && isUnder({ pid: parent, root, parents })
}

const listed = (processes: string): readonly Listed[] =>
  processes.split('\n').flatMap((line) => {
    const found = line.match(PROCESS)
    if (!found) return []
    return [{ pid: Number(found[1]), parent: Number(found[2]), text: found[3] ?? '' }]
  })

type Running = { processes: string; root: number }

// The tasks with a process under this run's. A daemon a task left behind keeps its name, but not its parent.
export const runningIn = ({ processes, root }: Running): ReadonlySet<string> => {
  const all = listed(processes)
  const parents = new Map(all.map(({ pid, parent }) => [pid, parent]))
  return new Set(
    all.flatMap(({ pid, text }) => {
      const project = text.match(PROJECT)?.[1]
      const target = text.match(TARGET)?.[1]
      if (!project || !target || !isUnder({ pid, root, parents })) return []
      return [`${project}:${target}`]
    }),
  )
}

type Others = { processes: string; checkout: string }

// Whether another Nx run is going in this checkout: two share Lighthouse's ports and delete each other's dist.
export const hasOtherRun = ({ processes, checkout }: Others) =>
  listed(processes).some(({ text }) => {
    const [program, script, command] = text.split(' ')
    return (
      !!program?.endsWith('node') &&
      script === `${checkout}/node_modules/.bin/nx` &&
      !!command?.startsWith('run')
    )
  })

type Timing = { id: string; state: State; startedAt: number; seconds: number }

const STATE_OF_STATUS = new Map<unknown, State>([
  ['success', STATES.passed],
  ['failure', STATES.failed],
  ['local-cache', STATES.restored],
  ['local-cache-kept-existing', STATES.restored],
  ['remote-cache', STATES.restored],
])

// The file NX_PROFILE names: one event a task, its times in microseconds.
export const timingsOf = (profile: unknown): readonly Timing[] =>
  (Array.isArray(profile) ? profile : []).flatMap((event: unknown) => {
    if (!isRecord(event) || !isRecord(event.args)) return []
    const { name: id, ts, dur } = event
    if (typeof id !== 'string' || typeof ts !== 'number' || typeof dur !== 'number') return []
    const state = STATE_OF_STATUS.get(event.args.status) ?? STATES.skipped
    return event.args.status ? [{ id, state, startedAt: ts / 1000, seconds: dur / 1e6 }] : []
  })

type Status = { status: string; worktree: string }
// Reads `git status --porcelain=v2 --branch`: its `# branch.` headers, then a line a change.
export const whereOf = ({ status, worktree }: Status): Where => {
  const lines = status.split('\n').filter(Boolean)
  const header = (name: string) =>
    lines.find((line) => line.startsWith(`# ${name} `))?.slice(name.length + 3) ?? ''
  return {
    worktree,
    branch: header('branch.head'),
    commit: header('branch.oid').slice(0, 9),
    isChanged: lines.some((line) => !line.startsWith('#')),
  }
}
