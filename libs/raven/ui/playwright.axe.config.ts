import { previewSuiteConfig } from '@tooling/web/playwright'
import { SUITE_PORTS } from '@tooling/web/suitePorts'

// axe-core over every component the library draws by itself, in every theme.
export default previewSuiteConfig({
  port: SUITE_PORTS.componentsAxe,
  serveScript: 'gallery',
  suite: 'axe',
})
