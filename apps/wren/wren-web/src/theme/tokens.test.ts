import { describe, expect, it } from 'bun:test'
import { COLORS, COLOR_TOKEN_NAMES, RADII, SIZES } from '@/theme/tokens'

// The web's own tokens, and those generated from `@raven/wren`.
const STYLESHEETS = [
  new URL('../styles/globals.scss', import.meta.url),
  new URL('../styles/_tokens.scss', import.meta.url),
]

// A token's name out of its `var()`: `--size-row-art`.
const nameOf = (token: string): string => token.replace(/^var\((--[a-z0-9-]+)\)$/, '$1')

describe('the tokens a component is handed by name', () => {
  it('are each declared in globals.scss or _tokens.scss, so a prop never names a token that is not there', async () => {
    const stylesheet = (await Promise.all(STYLESHEETS.map((url) => Bun.file(url).text()))).join()
    const named = [SIZES, RADII, COLORS, COLOR_TOKEN_NAMES].flatMap((group) =>
      Object.values<string>(group),
    )
    const missing = named.map(nameOf).filter((name) => !stylesheet.includes(`  ${name}:`))
    expect(missing).toEqual([])
  })
})
