import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { join } from 'node:path'

// The environment variables a run reads, each with the default a local run takes.
const E2E_ENV = {
  // The device as Vega's Appium driver names it: `vda://<serial>`, as `vda devices` lists it.
  device: 'VEGA_E2E_DEVICE',
  // The Vega CLI, which `vega which` and `vega run-app` are run through.
  vega: 'VEGA_CLI',
  // Where Appium keeps its drivers, outside this project so Appium never writes into it.
  appiumHome: 'APPIUM_HOME',
} as const

export const E2E_CONFIG = {
  device: process.env[E2E_ENV.device] ?? 'vda://emulator-5554',
  vega: process.env[E2E_ENV.vega] ?? join(process.env.HOME ?? '', 'vega', 'bin', 'vega'),
  appiumHome: process.env[E2E_ENV.appiumHome] ?? join(process.env.HOME ?? '', '.appium'),
  appiumPort: 4723,
  driver: '@amazon-devices/appium-vega-driver@3.34.1',
  // The release build `build:e2e` makes, naming the fixture as its server.
  vpkg: join(import.meta.dir, '..', 'build', 'aarch64-release', 'vega-device_aarch64.vpkg'),
  fixtureOrigin: `http://${FIXTURE_SERVER.host}:${FIXTURE_SERVER.appPort}`,
  fixturePort: FIXTURE_SERVER.appPort,
} as const
