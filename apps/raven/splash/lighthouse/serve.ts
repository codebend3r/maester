import { join } from 'node:path'
import { type LighthouseSite, builtSite, serveSites } from '@tooling/web/lighthouse'
import { CORS_HEADERS, GITHUB_RELEASES } from '@/e2e/releasesFixture'

/**
 * maester.tv for Lighthouse CI, served by `serveSites` (`@tooling/web/lighthouse`), which says how.
 * The pages that list versions ask GitHub for them from the browser. lighthouserc.json has Chrome
 * take `api.github.com` for the second site here, which answers the releases the browser suite
 * reads, so a score never depends on the internet or on GitHub's limit of 60 asks an hour.
 */

const DIST_DIR = join(import.meta.dirname, '..', 'dist')

const SITE = { host: '127.0.0.1', port: 4177 } as const satisfies LighthouseSite
const GITHUB = { host: '127.0.0.1', port: 4178 } as const satisfies LighthouseSite

// Lighthouse CI waits for the line this prints (lighthouserc.json's `startServerReadyPattern`).
await serveSites({
  servers: [
    await builtSite({ site: SITE, distDir: DIST_DIR, hasFallback: false }),
    { site: GITHUB, respond: () => Response.json(GITHUB_RELEASES, { headers: CORS_HEADERS }) },
  ],
})
