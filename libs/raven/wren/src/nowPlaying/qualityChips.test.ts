import { describe, expect, it } from 'bun:test'
import {
  AUDIO_CHIP_KINDS,
  AUDIO_CHIP_TONES,
  type AudioChip,
  type AudioChipHue,
  contrastRatio,
  mixColours,
} from '@raven/core'

import { AUDIO_CHIP_HUES, audioChipLookOf } from '@/nowPlaying/qualityChips'
import { WREN_PALETTES } from '@/palettes'
import { WREN_THEMES, type WrenThemeName } from '@/themes'

const FLAC: AudioChip = { kind: AUDIO_CHIP_KINDS.format, text: 'FLAC', tone: AUDIO_CHIP_TONES.flac }

const SIXTEEN: AudioChip = {
  kind: AUDIO_CHIP_KINDS.bitDepth,
  text: '16-bit',
  tone: AUDIO_CHIP_TONES.bits16,
}

type LookInProps = { chip: AudioChip; theme: WrenThemeName }

const lookIn = ({ chip, theme }: LookInProps) =>
  audioChipLookOf({ chip, theme, colors: WREN_PALETTES[theme] })

const ALPHA_MAX = 255
const PERCENT = 100

type WashOverProps = { wash: string; ground: string }

// The wash as it lands on a ground: its colour at its alpha over the ground's.
const washOver = ({ wash, ground }: WashOverProps): string | null =>
  mixColours({
    colour: wash.slice(0, 7),
    other: ground,
    share: (Number.parseInt(wash.slice(7, 9), 16) / ALPHA_MAX) * PERCENT,
  })

describe('audioChipLookOf', () => {
  it("paints Night's chips as drawn: a wash and an edge of the colour, the label in it, a dot before a format", () => {
    expect(lookIn({ chip: FLAC, theme: WREN_THEMES.night })).toEqual({
      text: 'FLAC',
      wash: `${AUDIO_CHIP_HUES.flac}1f`,
      edge: `${AUDIO_CHIP_HUES.flac}59`,
      ink: AUDIO_CHIP_HUES.flac,
      dot: AUDIO_CHIP_HUES.flac,
    })
    expect(lookIn({ chip: SIXTEEN, theme: WREN_THEMES.night }).dot).toBeNull()
  })

  it("gives Garnet's labels the theme's own text, since no pastel reads on its red", () => {
    expect(lookIn({ chip: FLAC, theme: WREN_THEMES.garnet }).ink).toBe(WREN_PALETTES.garnet.text)
  })

  it("paints a plain chip in the theme's second text colour", () => {
    const opus = { ...FLAC, text: 'OPUS', tone: AUDIO_CHIP_TONES.plain }
    expect(lookIn({ chip: opus, theme: WREN_THEMES.night }).dot).toBe(WREN_PALETTES.night.text2)
  })

  it('keeps every coloured label at 4.5:1 on its wash, on every ground of every theme but Garnet', () => {
    const tones = Object.keys(AUDIO_CHIP_HUES).filter(
      (tone): tone is AudioChipHue => tone in AUDIO_CHIP_HUES,
    )
    const faint = Object.values(WREN_THEMES)
      .filter((theme) => theme !== WREN_THEMES.garnet)
      .flatMap((theme) => {
        const { bg, surface, surface2, raised } = WREN_PALETTES[theme]
        return tones.flatMap((tone) => {
          const look = lookIn({ chip: { ...FLAC, tone }, theme })
          return [bg, surface, surface2, raised]
            .map(
              (ground) =>
                contrastRatio({
                  foreground: look.ink,
                  background: washOver({ wash: look.wash, ground }) ?? ground,
                }) ?? 0,
            )
            .filter((ratio) => ratio < 4.5)
            .map(() => `${theme}.${tone}`)
        })
      })
    expect(faint).toEqual([])
  })
})
