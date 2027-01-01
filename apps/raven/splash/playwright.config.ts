import { previewSuiteConfig } from '@tooling/web/playwright'

// Its own port, beside the dev server's (5190) and the web apps' Lighthouse servers (4173 to 4180).
const PORT = 4190

/**
 * maester.tv in a real browser: the built site, served by `vite preview` as Netlify serves it.
 * Each test answers GitHub itself.
 */
export default previewSuiteConfig({ port: PORT })
