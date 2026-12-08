import { describe, expect, it } from 'bun:test'
import { parseThemes } from '@raven/core'
import {
  AUDIO_CHIP_HUES,
  CHIP_INK_SHARES,
  THEME_SCHEMES,
  WREN_PALETTES,
  WREN_THEMES,
} from '@raven/wren'

const GLOBALS = new URL('./globals.scss', import.meta.url)

const stylesheet = await Bun.file(GLOBALS).text()

const blocks = parseThemes(stylesheet)

// A token's name as the apps key it: `--color-surface-2` is `surface2`.
const appKeyOf = (name: string): string =>
  name.replace('--color-', '').replace(/-(\w)/g, (_dash, letter: string) => letter.toUpperCase())

const RGB = /^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+)(%?))?\)$/

// A colour written either way, `rgb(4 8 7 / 66%)` or `rgba(4,8,7,0.66)`, as one comparable value.
const colourOf = (value: string): string => {
  const [, red, green, blue, alpha = '1', percent = ''] = RGB.exec(value) ?? []
  if (red === undefined) return value.toLowerCase()
  return [red, green, blue, Number(alpha) / (percent === '' ? 1 : 100)].join()
}

// A chip tone's token: `bits16` is `--color-audio-16-bit`.
const audioTokenOf = (tone: string): string =>
  `--color-audio-${tone.replace(/^bits(\d+)$/, '$1-bit')}`

const CHIP_INK_SHARE = '--chip-ink-share'

const namesOf = (theme: string): string[] => Object.keys(blocks[theme] ?? {}).toSorted()

describe("the stylesheet's themes", () => {
  it('has a block for every theme Settings offers, and no other', () => {
    expect(Object.keys(blocks).toSorted()).toEqual(Object.values(WREN_THEMES).toSorted())
  })

  it('gives every theme every colour Night declares', () => {
    const night = namesOf(WREN_THEMES.night)
    expect(night.length).toBeGreaterThan(0)
    const uneven = Object.values(WREN_THEMES).filter(
      (theme) => namesOf(theme).join() !== night.join(),
    )
    expect(uneven).toEqual([])
  })

  it("tells the browser each theme's scheme, the one the apps draw the system's bars by", () => {
    const wrong = Object.values(WREN_THEMES).filter(
      (theme) =>
        !new RegExp(
          `\\[data-theme='${theme}'\\] \\{[^}]*color-scheme: ${THEME_SCHEMES[theme]};`,
        ).test(stylesheet),
    )
    expect(wrong).toEqual([])
  })

  it("holds the same value as the apps' tokens for every colour of every theme", () => {
    const drifted = Object.values(WREN_THEMES).flatMap((theme) => {
      const web = Object.fromEntries(
        Object.entries(blocks[theme] ?? {}).map(([name, value]) => [
          appKeyOf(name),
          colourOf(value),
        ]),
      )
      return Object.entries(WREN_PALETTES[theme])
        .filter(([key, value]) => web[key] !== colourOf(value))
        .map(([key]) => `${theme}.${key}`)
    })
    expect(drifted).toEqual([])
  })

  it("gives each theme the chips' share of their colour that the apps give it", () => {
    const drifted = Object.values(WREN_THEMES).filter(
      (theme) => blocks[theme]?.[CHIP_INK_SHARE] !== `${CHIP_INK_SHARES[theme]}%`,
    )
    expect(drifted).toEqual([])
  })

  it("holds the apps' colour for every music chip", () => {
    const drifted = Object.entries(AUDIO_CHIP_HUES).filter(
      ([tone, hue]) => !stylesheet.includes(`${audioTokenOf(tone)}: ${hue};`),
    )
    expect(drifted).toEqual([])
  })
})
