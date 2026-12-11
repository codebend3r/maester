import { describe, expect, it } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { TITLED_PAGES } from '@/components/AppShell/titledPages'
import { SITE_TITLE, pageNameAt, titleOf, titledHtml } from '@/lib/pageTitles'

// The name of the section a path is in, among the frame's own.
const nameAt = (pathname: string): string | null => pageNameAt({ pathname, pages: TITLED_PAGES })

const WEB_DIR = join(import.meta.dirname, '..', '..')

describe('page titles', () => {
  it('names the site alone on home and outside every section', () => {
    expect(titleOf(nameAt('/'))).toBe(SITE_TITLE)
    expect(titleOf(nameAt('/movies/4'))).toBe(SITE_TITLE)
  })

  it('names the section first, on its own page and on every page under it', () => {
    expect(titleOf(nameAt('/coming-soon'))).toBe(`Requests · ${SITE_TITLE}`)
    expect(titleOf(nameAt('/coming-soon/movie/558449'))).toBe(`Requests · ${SITE_TITLE}`)
    expect(nameAt('/libraries/2')).toBe('Libraries')
    expect(nameAt('/history/everyone')).not.toBe(nameAt('/history'))
  })

  it('gives every section but home a page of its own', () => {
    expect(TITLED_PAGES.map(({ path }) => path)).not.toContain('/')
    expect(TITLED_PAGES).toContainEqual({ path: '/coming-soon', name: 'Requests' })
  })

  it("names a section in index.html's title and in the one a link's preview reads", async () => {
    const html = await readFile(join(WEB_DIR, 'index.html'), 'utf8')
    const titled = titledHtml({ html, page: 'Requests' })
    expect(titled).toContain(`<title>Requests · ${SITE_TITLE}</title>`)
    expect(titled).toContain(`<meta property="og:title" content="Requests · ${SITE_TITLE}" />`)
    expect(titled).not.toContain(`<title>${SITE_TITLE}</title>`)
  })

  it("carries the site's title in the manifest too", async () => {
    const manifest = await readFile(join(WEB_DIR, 'public', 'manifest.webmanifest'), 'utf8')
    expect(manifest).toContain(`"name": "${SITE_TITLE}"`)
  })

  it('fails on a page that has no title to name', () => {
    expect(() => titledHtml({ html: '<html></html>', page: 'Requests' })).toThrow()
  })
})
