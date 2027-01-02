import { previewSuiteConfig } from '@tooling/web/playwright'
import { SUITE_PORTS } from '@tooling/web/suitePorts'

// axe-core over every page of maester.tv, with GitHub answered as the flows answer it.
export default previewSuiteConfig({ port: SUITE_PORTS.splashAxe, suite: 'axe' })
