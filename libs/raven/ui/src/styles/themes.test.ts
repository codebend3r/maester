import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_THEME, THEMES, type ThemeId, parseThemes, parseTokens } from '@raven/core'

const globals = readFileSync(join(import.meta.dir, 'globals.scss'), 'utf8')
const themes = readFileSync(join(import.meta.dir, 'themes.scss'), 'utf8')
// Wren on the web's theme blocks, which its generated tokens partial holds.
const wrenTokens = readFileSync(
  join(import.meta.dir, '../../../../../apps/wren/wren-web/src/styles/_tokens.scss'),
  'utf8',
)

// Each of Raven's colours in a theme Wren shares, by the Wren colour it wears.
const FROM_WREN = {
  '--color-night': '--color-bg',
  '--color-canopy': '--color-surface',
  '--color-canopy-hi': '--color-raised',
  '--color-deep': '--color-field',
  '--color-moss': '--color-surface-2',
  '--color-moss-hi': '--color-raised',
  '--color-bark': '--color-text',
  '--color-birch': '--color-text-2',
  '--color-lichen': '--color-text-3',
  '--color-moss-line': '--color-text-3',
  '--color-leaf': '--color-accent',
  '--color-leaf-hi': '--color-accent',
  '--color-amber': '--color-accent',
  '--color-on-leaf': '--color-accent-ink',
  '--color-leaf-bright': '--color-accent-text',
  '--color-fern': '--color-ok',
} as const

// The themes Raven and Wren both wear, in the same colours.
const SHARED_WITH_WREN = ['banana', 'lilac', 'sky'] as const satisfies readonly ThemeId[]

// The declarations in a theme's block of themes.scss, by name.
const themeBlock = (id: string): Map<string, string> => {
  const start = themes.indexOf(`[data-theme='${id}'] {`)
  if (start === -1) return new Map()
  const body = themes.slice(start, themes.indexOf('\n}', start))
  return new Map(
    [...body.matchAll(/^\s*(--[\w-]+):\s*(.+);$/gm)].map(([, name = '', value = '']) => [
      name,
      value,
    ]),
  )
}

describe('THEMES', () => {
  it('has a block in themes.scss for every theme, each declaring the same tokens', () => {
    const names = [...themeBlock(DEFAULT_THEME).keys()]
    expect(names.length).toBeGreaterThan(0)
    THEMES.forEach((theme) => {
      expect([...themeBlock(theme.id).keys()]).toEqual(names)
    })
  })

  it("keeps Verdigris's block the same as the defaults on :root", () => {
    const root = new Map(parseTokens(globals).map((token) => [token.name, token.value]))
    themeBlock(DEFAULT_THEME).forEach((value, name) => {
      expect(root.get(name)).toBe(value)
    })
  })

  it('parses into one set of colours per theme, each with its own ground', () => {
    const parsed = parseThemes(themes)
    expect(Object.keys(parsed)).toEqual(THEMES.map((theme) => theme.id))
    THEMES.forEach((theme) => {
      expect(parsed[theme.id]).toHaveProperty('--color-night')
      expect(parsed[theme.id]).toEqual(Object.fromEntries(themeBlock(theme.id)))
    })
  })

  it('sets a light colour scheme on exactly the light themes', () => {
    THEMES.forEach((theme) => {
      const start = themes.indexOf(`[data-theme='${theme.id}'] {`)
      const block = themes.slice(start, themes.indexOf('\n}', start))
      expect(block).toContain(`color-scheme: ${theme.tone};`)
    })
  })

  it.each(SHARED_WITH_WREN)(
    "wears Wren's %s: each mapped colour is the value Wren on the web gives it",
    (id) => {
      const raven = Object.fromEntries(themeBlock(id))
      const wren = parseThemes(wrenTokens)[id] ?? {}
      expect(Object.keys(wren).length).toBeGreaterThan(0)
      Object.entries(FROM_WREN).forEach(([ravenName, wrenName]) => {
        expect({ [ravenName]: raven[ravenName] }).toEqual({ [ravenName]: wren[wrenName] })
      })
    },
  )
})
