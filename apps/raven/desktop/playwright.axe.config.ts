import { PAGE_ORIGIN } from '@raven/core'
import { desktopPageSuiteConfig } from '@tooling/web/playwright'
import { SUITE_PORTS } from '@tooling/web/suitePorts'
import { PAGE_FIXTURE_PORT } from '@/e2e/pageHost'

// axe-core over the pages Raven on the desktop adds to or changes, against the server's fixture.
export default desktopPageSuiteConfig({
  port: PAGE_FIXTURE_PORT,
  servedOn: SUITE_PORTS.ravenDesktopAxe,
  pageOrigin: PAGE_ORIGIN,
})
