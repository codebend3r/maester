import { FIXTURE_SERVER } from '@raven/core/fixtureServer'

// The port of the server the accessibility suite's page asks for everything under `/api`.
export const PAGE_FIXTURE_PORT = FIXTURE_SERVER.ravenDesktopPort

export const PAGE_FIXTURE_ORIGIN = `http://${FIXTURE_SERVER.host}:${PAGE_FIXTURE_PORT}`
