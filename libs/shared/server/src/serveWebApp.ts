import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import fastifyStatic from '@fastify/static'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { CACHE_POLICIES, HEADERS } from '@shared/http'
import { pagePolicyOf } from '@/pagePolicy'
import { SpaFallbackFilter } from '@/spaFallbackFilter'

type ServeWebAppProps = {
  app: NestFastifyApplication
  webDir: string | null
  serverPrefixes: readonly string[]
}

/**
 * Hands out the built web app from `webDir` beside the server's own routes,
 * so in Docker there is one port and no CORS. With no `webDir` (in
 * development, where Vite serves the app and proxies to the server) a miss is
 * a plain 404. `serverPrefixes` name where the server's routes live, so a miss
 * under one stays JSON instead of becoming the app's page. Every page goes out
 * with a Content Security Policy that names what it carries inline
 * (`webPagePolicy`).
 */
export const serveWebApp = async ({
  app,
  webDir,
  serverPrefixes,
}: ServeWebAppProps): Promise<void> => {
  if (webDir) {
    /**
     * Registered straight on Fastify and awaited: Nest's own useStaticAssets
     * imports the plugin lazily and drops the promise, so the plugin lands
     * after Fastify has started booting and `ready()` never resolves.
     */
    await app.register(fastifyStatic, {
      root: webDir,
      prefix: '/',
      // A section's own page, written by the web app's build as `<its path>.html`, answers at its address.
      extensions: ['html'],
      // Vite fingerprints everything under /assets, so it never goes stale.
      setHeaders: (reply, path) => {
        reply.header(
          HEADERS.cacheControl,
          path.includes('/assets/') ? CACHE_POLICIES.immutable : CACHE_POLICIES.noCache,
        )
        // Read at each answer, as the fallback's page is: a rebuilt app may carry other inline blocks.
        if (path.endsWith('.html')) {
          reply.header(HEADERS.contentSecurityPolicy, pagePolicyOf(readFileSync(path, 'utf8')))
        }
      },
    })
  }
  app.useGlobalFilters(
    new SpaFallbackFilter({
      indexPath: webDir ? join(webDir, 'index.html') : null,
      serverPrefixes,
    }),
  )
}
