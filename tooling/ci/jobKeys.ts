import { createHash } from 'node:crypto'
import { type NxJsonConfiguration, readNxJson } from 'nx/src/config/nx-json'
import type { ProjectGraph } from 'nx/src/config/project-graph'
import { createProjectGraphAsync } from 'nx/src/devkit-exports'
import { createTaskHasher } from 'nx/src/hasher/create-task-hasher'
import {
  getTaskDetails,
  hashTasks,
  hashTasksThatDoNotDependOnOutputsOfOtherTasks,
} from 'nx/src/hasher/hash-task'
import { createTaskGraph } from 'nx/src/tasks-runner/create-task-graph'

/**
 * The key each job of a workflow is remembered under once it passes, so a job that already
 * passed on exactly what this commit holds does not do its work again. Raven's Mac and Windows builds one for each of
 * their own parts, the engine, the app and the player's tests, so one can be skipped while the
 * others run. The workflow's own lookup job runs it with the workflow's file name (the
 * job-passes action), which prints one `<job> <key>` line per job and asks the Nx remote cache
 * whether an entry sits under each.
 *
 * A job's key is a fingerprint of everything its result depends on: the Nx hash of every
 * task it runs, the tasks they build on included, and the CI files that set the job up. A
 * job that passes writes an entry under its key to the cache (the remember-pass action), and
 * a later run that makes the same key finds it there. The hashes are made on the lookup's
 * Linux runner, so they are not the keys Nx itself caches under on a Mac or on Windows; they
 * only have to change when an input does.
 */

/**
 * What a job runs: the Nx targets its steps run, and the projects it runs them on. A job
 * that names no project runs them on every project that has them, as `nx run-many -t` does. One
 * with `onMac` runs on a Mac.
 */
type Suite = { projects?: string[]; targets: string[]; onMac?: true }

// Each workflow's file name, and each of its job ids, or the parts of a job that has several, with what it runs.
type Workflows = Record<string, Record<string, Suite>>

/**
 * Every workflow whose jobs are remembered and what each job runs, which `ci_workflows.py`
 * reads too, to hold it to the workflows' own steps.
 */
const SUITES_FILE = new URL('jobSuites.json', import.meta.url)

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null

const isNames = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every((name) => typeof name === 'string')

const isSuite = (value: unknown): value is Suite =>
  isObject(value) &&
  'targets' in value &&
  isNames(value.targets) &&
  (!('projects' in value) || isNames(value.projects)) &&
  (!('onMac' in value) || value.onMac === true)

const isWorkflows = (value: unknown): value is Workflows =>
  isObject(value) &&
  Object.values(value).every((jobs) => isObject(jobs) && Object.values(jobs).every(isSuite))

const KEY_PREFIX = 'job-pass'

type Graphs = { projectGraph: ProjectGraph; nxJson: NxJsonConfiguration }

type ProjectsOfProps = { suite: Suite; projectGraph: ProjectGraph }

const projectsOf = ({ suite, projectGraph }: ProjectsOfProps): string[] => {
  if (suite.projects) return suite.projects
  return Object.values(projectGraph.nodes)
    .filter((node) => suite.targets.every((target) => !!node.data.targets?.[target]))
    .map((node) => node.name)
    .toSorted()
}

type TaskHashesProps = Graphs & { suite: Suite }

/**
 * The hash of every task the suite's targets run, each as `id=hash`. A task that reads the
 * outputs of the tasks before it (Wren for Mac's flows read the web app's build) is hashed
 * here with none of them built, which every selection's fresh checkout has in common, and
 * the hashes of the tasks that build them stand in for what they would hold.
 */
const taskHashes = async ({ suite, projectGraph, nxJson }: TaskHashesProps): Promise<string[]> => {
  const taskGraph = createTaskGraph(
    projectGraph,
    {},
    projectsOf({ suite, projectGraph }),
    suite.targets,
    undefined,
    {},
  )
  const hasher = createTaskHasher(projectGraph, nxJson)
  const details = getTaskDetails()
  const deferred = await hashTasksThatDoNotDependOnOutputsOfOtherTasks(
    hasher,
    projectGraph,
    taskGraph,
    nxJson,
    details,
  )
  const late = Object.values(taskGraph.tasks).filter((task) => deferred.has(task.id))
  if (late.length > 0) {
    const envs = Object.fromEntries(late.map((task) => [task.id, process.env]))
    await hashTasks(hasher, projectGraph, taskGraph, envs, details, late)
  }
  const tasks = Object.values(taskGraph.tasks)
  if (tasks.length === 0) throw new Error(`no project has the targets ${suite.targets.join(', ')}`)
  return tasks
    .map((task) => {
      if (!task.hash) throw new Error(`Nx left ${task.id} without a hash`)
      return `${task.id}=${task.hash}`
    })
    .toSorted()
}

/**
 * What sets a Mac's job up beside the workflow that lists it, as git's pathspecs: every action but
 * those only Linux or Windows runs, since GitHub hands out few Macs. An action not named here is
 * counted, so a new one can never leave a Mac's old pass standing.
 */
const MAC_FILES = [
  '.github/actions',
  ':(exclude).github/actions/raven-android-avd',
  ':(exclude).github/actions/raven-app-*',
  ':(exclude).github/actions/raven-vega-app',
  ':(exclude).github/actions/raven-windows-*',
  ':(exclude).github/actions/raven-xcode-cloud',
  'scripts/*.sh',
  'scripts/ci_devices.py',
  'tooling/ci/devices.json',
] as const

type CiFilesHashProps = { files: readonly string[] }

// git's own hash of each CI file a job's result depends on beside its Nx inputs, one line per file.
const ciFilesHash = ({ files }: CiFilesHashProps): string => {
  const listed = Bun.spawnSync(['git', 'ls-files', '-s', '--', ...files])
  const lines = listed.stdout.toString().trim()
  if (listed.exitCode !== 0 || lines === '') throw new Error('git listed no CI files')
  return lines
}

type KeyOfProps = Graphs & { job: string; suite: Suite; workflow: string }

const keyOf = async ({
  job,
  suite,
  workflow,
  projectGraph,
  nxJson,
}: KeyOfProps): Promise<string> => {
  const setUpBy = suite.onMac ? MAC_FILES : ['.github/actions']
  const ci = ciFilesHash({ files: [`.github/workflows/${workflow}`, ...setUpBy] })
  const hashes = await taskHashes({ suite, projectGraph, nxJson })
  const digest = createHash('sha256')
    .update([job, ci, ...hashes].join('\n'))
    .digest('hex')
  return `${KEY_PREFIX}-${job}-${digest}`
}

// A key that cannot be made fails the script, and the action then runs every job in full.
const main = async (): Promise<void> => {
  const workflows: unknown = await Bun.file(SUITES_FILE).json()
  if (!isWorkflows(workflows)) throw new Error(`${SUITES_FILE.pathname} names no suites`)
  const workflow = process.argv[2] ?? ''
  const jobs = workflows[workflow]
  if (!jobs) throw new Error(`name a workflow: ${Object.keys(workflows).join(' or ')}`)
  const projectGraph = await createProjectGraphAsync()
  const nxJson = readNxJson() ?? {}
  const lines = await Promise.all(
    Object.entries(jobs).map(async ([job, suite]) => {
      const key = await keyOf({ job, suite, workflow, projectGraph, nxJson })
      return `${job} ${key}`
    }),
  )
  process.stdout.write(`${lines.join('\n')}\n`)
}

await main()
// Nx keeps its plugin workers alive, which would hold the process open.
process.exit(0)
