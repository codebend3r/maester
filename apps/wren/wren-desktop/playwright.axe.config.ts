import { WREN_PAGE_ORIGIN } from '@raven/wren'
import { desktopPageSuiteConfig } from '@tooling/web/playwright'
import { SUITE_PORTS } from '@tooling/web/suitePorts'
import { FIXTURE_PORT } from '@/e2e/fixture'

// axe-core over Wren for Mac's pages, against the same fixture as the flows.
export default desktopPageSuiteConfig({
  port: FIXTURE_PORT,
  servedOn: SUITE_PORTS.wrenDesktopAxe,
  pageOrigin: WREN_PAGE_ORIGIN,
})
