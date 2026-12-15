import { APP_NAME } from '@/identity'
import { E2E_CONFIG } from '@e2e/e2eConfig'

type VegaProps = { args: readonly string[] }

// Runs the Vega CLI and answers what it printed, failing the run when it fails.
const vega = async ({ args }: VegaProps): Promise<string> => {
  const child = Bun.spawn([E2E_CONFIG.vega, ...args], { stdout: 'pipe', stderr: 'pipe' })
  const [output, errors, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  if (code !== 0) throw new Error(`vega ${args.join(' ')} failed: ${errors || output}`)
  return output
}

// The folder of the SDK's `vda`, which Vega's Appium driver runs by name.
export const vdaFolder = async (): Promise<string> => {
  const lines = (await vega({ args: ['which', 'vda'] })).trim().split('\n')
  const path = lines.at(-1) ?? ''
  return path.slice(0, path.lastIndexOf('/'))
}

/**
 * Puts the build on the device and opens it, with the fixture's port on the Mac reachable from
 * the device's own loopback, as `adb reverse` does for Android.
 */
export const installApp = async (): Promise<void> => {
  await vega({
    args: ['device', 'start-port-forwarding', '-p', String(E2E_CONFIG.fixturePort), '-f', 'false'],
  })
  await vega({ args: ['run-app', E2E_CONFIG.vpkg] })
}

/**
 * Stops the app a run before this one left open, so a video it was still playing saves no spot
 * after this run has cleared them. A device that never held the app has nothing to stop.
 */
export const stopApp = async (): Promise<void> => {
  await vega({ args: ['device', 'terminate-app', '-a', APP_NAME] }).catch(() => undefined)
}

// The remote's buttons a flow presses, in the names `inputd-cli` takes.
export const REMOTE_KEYS = {
  up: 'KEY_UP',
  down: 'KEY_DOWN',
  left: 'KEY_LEFT',
  right: 'KEY_RIGHT',
  select: 'KEY_ENTER',
  back: 'KEY_BACK',
  playPause: 'KEY_PLAYPAUSE',
} as const

type RemoteKey = (typeof REMOTE_KEYS)[keyof typeof REMOTE_KEYS]

type PressKeyProps = { key: RemoteKey }

// Presses one of the remote's buttons on the device, as a viewer would.
export const pressKey = async ({ key }: PressKeyProps): Promise<void> => {
  await vega({ args: ['device', 'run-cmd', '-c', `inputd-cli button_press ${key}`] })
}
