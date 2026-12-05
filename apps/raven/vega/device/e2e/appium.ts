import { E2E_CONFIG } from '@e2e/e2eConfig'
import { vdaFolder } from '@e2e/vegaCli'

const APPIUM = 'node_modules/.bin/appium'

const READY_TRIES = 60

const READY_EVERY_MS = 500

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const isAnswering = async (): Promise<boolean> =>
  fetch(`http://127.0.0.1:${E2E_CONFIG.appiumPort}/status`)
    .then((response) => response.ok)
    .catch(() => false)

// Where the server's log goes: a pipe nobody reads closes, and Appium dies writing to it.
const LOG = `${import.meta.dir}/../build/appium.log`

type AppiumProps = { env: Record<string, string | undefined> }

const appium =
  ({ env }: AppiumProps) =>
  (args: readonly string[]) =>
    Bun.spawn([APPIUM, ...args], { cwd: `${import.meta.dir}/..`, env, stdout: 'pipe' })

// Whether Appium already holds Vega's driver, which `driver install` would refuse to add twice.
const hasDriver = async (run: ReturnType<typeof appium>): Promise<boolean> => {
  const child = run(['driver', 'list', '--installed', '--json'])
  const listed = await new Response(child.stdout).text()
  await child.exited
  return listed.includes('"vega"')
}

/**
 * Starts Appium with Vega's driver, installing the driver into `APPIUM_HOME` first when it is
 * not there: through Appium, which uses npm, since the driver bundles a package the registry
 * does not serve and Bun will not install. Answers a stop for the end of the run.
 */
export const startAppium = async (): Promise<() => void> => {
  const env = {
    ...process.env,
    APPIUM_HOME: E2E_CONFIG.appiumHome,
    PATH: `${await vdaFolder()}:${process.env.PATH ?? ''}`,
  }
  const run = appium({ env })
  if (!(await hasDriver(run))) {
    await run(['driver', 'install', '--source=npm', E2E_CONFIG.driver]).exited
  }
  const server = Bun.spawn([APPIUM, '--port', String(E2E_CONFIG.appiumPort)], {
    cwd: `${import.meta.dir}/..`,
    env,
    stdout: Bun.file(LOG),
    stderr: Bun.file(LOG),
  })
  const tries = Array.from({ length: READY_TRIES }, (_, index) => index)
  const isReady = await tries.reduce<Promise<boolean>>(
    async (ready) => (await ready) || (await sleep(READY_EVERY_MS).then(isAnswering)),
    Promise.resolve(false),
  )
  if (!isReady) throw new Error('Appium did not start')
  return () => server.kill()
}
