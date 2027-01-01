import { previewSuiteConfig } from '@tooling/web/playwright'

// Its own port, beside maester.tv's previews (4190 and 4191).
const PORT = 4192

// axe-core over Sparrow's page in every state it has, with its API answered by `e2e/scenes.ts`.
export default previewSuiteConfig({ port: PORT, suite: 'axe' })
