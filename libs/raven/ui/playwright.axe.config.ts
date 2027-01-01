import { previewSuiteConfig } from '@tooling/web/playwright'

const PORT = 4195

// axe-core over every component the library draws by itself, in every theme.
export default previewSuiteConfig({ port: PORT, serveScript: 'gallery', suite: 'axe' })
