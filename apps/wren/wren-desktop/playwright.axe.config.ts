import { WREN_PAGE_ORIGIN } from '@raven/wren'
import { desktopPageSuiteConfig } from '@tooling/web/playwright'
import { FIXTURE_PORT, PAGE_SERVED_ON } from '@/e2e/fixture'

// axe-core over Wren for Mac's pages, against the same fixture as the flows.
export default desktopPageSuiteConfig({
  port: FIXTURE_PORT,
  servedOn: PAGE_SERVED_ON,
  pageOrigin: WREN_PAGE_ORIGIN,
})
