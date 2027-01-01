import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { createNodeTimers, listenWebHost } from '@shared/desktop'
import { SUITE_PORTS } from '@tooling/web/suitePorts'
import { WEB_DIST } from '@/build/forgeOptions'
import { PAGE_FIXTURE_ORIGIN } from '@/e2e/pageHost'
import { createRavenHostHandler } from '@/main/webHost'

const warn = (message: string): void => console.warn(message)

// Raven's page as the desktop app serves it, for the accessibility suite's browser.
await listenWebHost({
  createServer: (listener) => createServer(listener),
  handler: createRavenHostHandler({
    root: WEB_DIST,
    serverOrigin: () => PAGE_FIXTURE_ORIGIN,
    homeOrigin: PAGE_FIXTURE_ORIGIN,
    authOrigin: null,
    readFile: (path) => readFile(path),
    timers: createNodeTimers(),
    warn,
    info: warn,
  }),
  port: SUITE_PORTS.ravenDesktopAxe,
  addresses: [FIXTURE_SERVER.host],
  warn,
})
