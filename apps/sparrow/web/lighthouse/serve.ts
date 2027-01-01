import { join } from 'node:path'
import { type LighthouseSite, builtSite, serveSites } from '@tooling/web/lighthouse'
import { SCENES, type Scene, answerOf } from '@/e2e/scenes'

/**
 * Sparrow's page for Lighthouse CI, served by `serveSites` (`@tooling/web/lighthouse`), which says
 * how: the sign-in page on one site, a signed-in chat on the other. `e2e/scenes.ts` answers the API.
 *
 * lighthouserc.json skips the console's errors: Chrome logs the 401 that says nobody is signed in and
 * the 404 that says the server is no sandbox, and both are how Sparrow answers.
 */

const DIST_DIR = join(import.meta.dirname, '..', 'dist')

const SITES = {
  [SCENES.signIn]: { host: '127.0.0.1', port: 4179 },
  [SCENES.chat]: { host: '127.0.0.1', port: 4180 },
} as const satisfies Partial<Record<Scene, LighthouseSite>>

type ServerOfProps = { scene: Scene; site: LighthouseSite }

const serverOf = ({ scene, site }: ServerOfProps) =>
  builtSite({
    site,
    distDir: DIST_DIR,
    hasFallback: false,
    answerApi: (request) => {
      const { status, body } = answerOf({ scene, pathname: new URL(request.url).pathname })
      return Response.json(body, { status })
    },
  })

// Lighthouse CI waits for the line this prints (lighthouserc.json's `startServerReadyPattern`).
await serveSites({
  servers: await Promise.all([
    serverOf({ scene: SCENES.signIn, site: SITES.signIn }),
    serverOf({ scene: SCENES.chat, site: SITES.chat }),
  ]),
})
