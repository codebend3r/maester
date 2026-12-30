import { readNxJson } from 'nx/src/config/nx-json'
import { createProjectGraphAsync } from 'nx/src/devkit-exports'
import { createTaskHasher } from 'nx/src/hasher/create-task-hasher'
import { getTaskDetails, hashTasks } from 'nx/src/hasher/hash-task'
import { getCache } from 'nx/src/tasks-runner/cache'
import { createTaskGraph } from 'nx/src/tasks-runner/create-task-graph'
import { createOverrides } from 'nx/src/utils/command-line-utils'

/**
 * Whether Nx's cache, this Mac's or the remote one, holds a pass of a task on exactly what is
 * checked out. A device's local job (scripts/local_ci_app.sh) asks before it boots a simulator or an
 * emulator and installs the app, which a pass Nx only replays needs none of:
 *
 *   bun tooling/ci/hasPass.ts @raven/app:e2e --device <id>
 *
 * It exits 0 when there is one and 1 when there is none or it cannot tell. Only Nx decides what
 * runs: the job then runs the same task through `nx run`, which replays the pass.
 */
const main = async (): Promise<boolean> => {
  const [name = '', ...args] = process.argv.slice(2)
  // A target may have colons of its own (`e2e:ipad`); a project has none.
  const [project, ...words] = name.split(':')
  const target = words.join(':')
  if (!project || !target) throw new Error('name a task: <project>:<target> [its arguments]')
  const projectGraph = await createProjectGraphAsync()
  const nxJson = readNxJson() ?? {}
  // The arguments are part of a task's hash, so they are read as `nx run` reads them.
  const overrides = createOverrides(args)
  const taskGraph = createTaskGraph(
    projectGraph,
    {},
    [project],
    [target],
    undefined,
    overrides,
    true,
  )
  const tasks = Object.values(taskGraph.tasks)
  const envs = Object.fromEntries(tasks.map((task) => [task.id, process.env]))
  const hasher = createTaskHasher(projectGraph, nxJson)
  await hashTasks(hasher, projectGraph, taskGraph, envs, getTaskDetails(), tasks)
  const cache = getCache({})
  await cache.init()
  const [task] = tasks
  if (!task) throw new Error(`no task is named ${name}`)
  const result = await cache.get(task)
  return result?.code === 0
}

const hasPass = await main().catch((error: unknown) => {
  console.error(error)
  return false
})
// Nx keeps its plugin workers alive, which would hold the process open.
process.exit(hasPass ? 0 : 1)
