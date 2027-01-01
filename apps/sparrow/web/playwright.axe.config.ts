import { previewSuiteConfig } from '@tooling/web/playwright'
import { SUITE_PORTS } from '@tooling/web/suitePorts'

// axe-core over Sparrow's page in every state it has, with its API answered by `e2e/scenes.ts`.
export default previewSuiteConfig({ port: SUITE_PORTS.sparrowAxe, suite: 'axe' })
