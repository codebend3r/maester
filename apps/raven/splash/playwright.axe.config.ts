import { previewSuiteConfig } from '@tooling/web/playwright'

// Its own port, so it never meets the flows' preview (4190).
const PORT = 4191

// axe-core over every page of maester.tv, with GitHub answered as the flows answer it.
export default previewSuiteConfig({ port: PORT, suite: 'axe' })
