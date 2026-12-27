import { describe, expect, it } from 'bun:test'
import { netlifyHeadersFor } from '@tooling/web/viteRaven'

const PAGE = new URL('../index.html', import.meta.url)

describe('the headers Netlify sends with the site', () => {
  it("cover every path, and name the page's one inline script and style by hash", async () => {
    const [path, ...lines] = netlifyHeadersFor(await Bun.file(PAGE).text())
      .trimEnd()
      .split('\n')
    expect(path).toBe('/*')
    expect(lines.slice(0, 2)).toEqual([
      '  x-content-type-options: nosniff',
      '  x-frame-options: DENY',
    ])
    expect(lines[2]).toMatch(
      /^ {2}content-security-policy: default-src 'self'; script-src 'self' 'sha256-[\w+/]{43}='; style-src 'self' 'sha256-[\w+/]{43}=';/,
    )
    expect(lines).toHaveLength(3)
  })
})
