import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { TITLED_PAGES } from '@/components/AppShell/titledPages'
import { titledHtml } from '@/lib/pageTitles'

/**
 * Runs after the build: writes a copy of `dist/index.html` for each section,
 * named for it, at `dist/<section's path>.html`. Netlify and Raven's own
 * server answer a section's address with that file, so a link shared to
 * Requests previews as Requests; the app then runs from it as from the index.
 */
const DIST = join(import.meta.dirname, '..', 'dist')

const html = await readFile(join(DIST, 'index.html'), 'utf8')

await Promise.all(
  TITLED_PAGES.map(async ({ path, name }) => {
    const file = join(DIST, `${path}.html`)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, titledHtml({ html, page: name }))
  }),
)
