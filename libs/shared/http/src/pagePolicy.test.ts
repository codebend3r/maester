import { describe, expect, it } from 'bun:test'
import { inlineBlocksOf, webPagePolicy } from '@/pagePolicy'

const PAGE =
  '<script>theme()</script><STYLE>.loader {}</STYLE><script type="module" src="/a.js"></script>'

describe('inlineBlocksOf', () => {
  it('finds what a page carries inline, and no script that is a file', () => {
    expect(inlineBlocksOf(PAGE)).toEqual({ scripts: ['theme()'], styles: ['.loader {}'] })
    expect(inlineBlocksOf('<p></p>')).toEqual({ scripts: [], styles: [] })
  })
})

describe('webPagePolicy', () => {
  const policy = webPagePolicy({ html: PAGE, sha256: (text) => `<${text}>` })
  const directives = policy.split('; ')

  it("runs the page's own files and what it carries inline, by hash, and nothing else", () => {
    expect(directives).toContain("script-src 'self' 'sha256-<theme()>'")
    expect(directives).toContain("style-src 'self' 'sha256-<.loader {}>'")
    expect(policy).not.toContain('unsafe')
  })

  it('lets no other site frame the page, and no plugin or base address in', () => {
    expect(directives).toContain("frame-ancestors 'none'")
    expect(directives).toContain("object-src 'none'")
    expect(directives).toContain("base-uri 'none'")
  })
})
