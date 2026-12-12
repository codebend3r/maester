import {
  AUDIO_CHIP_KINDS,
  AUDIO_CHIP_TONES,
  type AudioChip,
  type AudioChipHue,
  mixColours,
} from '@raven/core'

import type { Palette } from '@/palettes'
import { WREN_THEMES, type WrenThemeName } from '@/themes'

/**
 * A music file's chips' colours, Raven's own (`--color-audio-*` in raven's `globals.scss`), the
 * same in every theme: one for each of the five commonest formats and bit depths. Wren on the
 * web's `globals.scss` holds the same values.
 */
export const AUDIO_CHIP_HUES = {
  [AUDIO_CHIP_TONES.flac]: '#6fd3d6',
  [AUDIO_CHIP_TONES.alac]: '#9fb4f7',
  [AUDIO_CHIP_TONES.wav]: '#e6a2e0',
  [AUDIO_CHIP_TONES.mp3]: '#f2c79a',
  [AUDIO_CHIP_TONES.aac]: '#c9d48a',
  [AUDIO_CHIP_TONES.bits1]: '#b8a2f0',
  [AUDIO_CHIP_TONES.bits8]: '#c4b5a8',
  [AUDIO_CHIP_TONES.bits16]: '#8fdca6',
  [AUDIO_CHIP_TONES.bits24]: '#f0cf5e',
  [AUDIO_CHIP_TONES.bits32]: '#f59a8f',
} as const satisfies Record<AudioChipHue, string>

/**
 * How much of its colour a chip's label carries in each theme, in percent, the rest being the
 * theme's text: all of it on the darks, where the pastel reads at 4.5:1 or better, less on the
 * lights, and none on Garnet's red, where no pastel reads. Wren on the web's `globals.scss`
 * gives each theme's block the same `--chip-ink-share`.
 */
export const CHIP_INK_SHARES = {
  [WREN_THEMES.night]: 100,
  [WREN_THEMES.paper]: 40,
  [WREN_THEMES.garnet]: 0,
  [WREN_THEMES.blush]: 40,
  [WREN_THEMES.mint]: 30,
  [WREN_THEMES.dracula]: 60,
  [WREN_THEMES.midnight]: 100,
  [WREN_THEMES.banana]: 30,
  [WREN_THEMES.ember]: 100,
  [WREN_THEMES.lilac]: 30,
  [WREN_THEMES.sky]: 30,
} as const satisfies Record<WrenThemeName, number>

// The chip's wash under its label and its edge, each as a share of its colour over the ground.
const WASH_ALPHA = '1f'
const EDGE_ALPHA = '59'

// A chip as Wren paints it: its words, its wash, its edge, its label's colour and whether a dot leads it.
export type AudioChipLook = {
  text: string
  wash: string
  edge: string
  ink: string
  // The dot of its colour that leads a format, so the format reads first in a row of chips.
  dot: string | null
}

type AudioChipLookOfProps = { chip: AudioChip; theme: WrenThemeName; colors: Palette }

/**
 * A chip in Wren's look, as the apps on React Native paint it: a soft wash of its colour with a
 * fine edge of it, the label in its colour mixed into the theme's text by the theme's share, a
 * format led by a dot. A plain chip wears the theme's second text colour in the same way.
 */
export const audioChipLookOf = ({ chip, theme, colors }: AudioChipLookOfProps): AudioChipLook => {
  const hue = chip.tone === AUDIO_CHIP_TONES.plain ? colors.text2 : AUDIO_CHIP_HUES[chip.tone]
  return {
    text: chip.text,
    wash: `${hue}${WASH_ALPHA}`,
    edge: `${hue}${EDGE_ALPHA}`,
    ink: mixColours({ colour: hue, other: colors.text, share: CHIP_INK_SHARES[theme] }) ?? hue,
    dot: chip.kind === AUDIO_CHIP_KINDS.format ? hue : null,
  }
}
