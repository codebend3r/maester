import { PAGE_ORIGIN } from '@raven/core'
import { desktopPageSuiteConfig } from '@tooling/web/playwright'
import { PAGE_FIXTURE_PORT, PAGE_SERVED_ON } from '@/e2e/pageHost'

// axe-core over the pages Raven on the desktop adds to or changes, against the server's fixture.
export default desktopPageSuiteConfig({
  port: PAGE_FIXTURE_PORT,
  servedOn: PAGE_SERVED_ON,
  pageOrigin: PAGE_ORIGIN,
})
