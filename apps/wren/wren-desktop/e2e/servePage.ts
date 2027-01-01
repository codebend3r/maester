import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { createNodeTimers, listenWebHost } from '@shared/desktop'
import { SUITE_PORTS } from '@tooling/web/suitePorts'
import { WEB_DIST } from '@/build/forgeOptions'
import { FIXTURE_ORIGIN } from '@/e2e/fixture'
import { createWrenHostHandler } from '@/main/webHost'

const warn = (message: string): void => console.warn(message)

// Wren for Mac's page as the app serves it, for the accessibility suite's browser.
await listenWebHost({
  createServer: (listener) => createServer(listener),
  handler: createWrenHostHandler({
    root: WEB_DIST,
    serverOrigin: FIXTURE_ORIGIN,
    readFile: (path) => readFile(path),
    timers: createNodeTimers(),
    warn,
    info: warn,
  }),
  port: SUITE_PORTS.wrenDesktopAxe,
  addresses: [FIXTURE_SERVER.host],
  warn,
})
