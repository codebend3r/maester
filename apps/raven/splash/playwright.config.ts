import { previewSuiteConfig } from '@tooling/web/playwright'
import { SUITE_PORTS } from '@tooling/web/suitePorts'

/**
 * maester.tv in a real browser: the built site, served by `vite preview` as Netlify serves it.
 * Each test answers GitHub itself.
 */
export default previewSuiteConfig({ port: SUITE_PORTS.splashFlows })
