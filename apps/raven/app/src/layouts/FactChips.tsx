import {
  AUDIO_CHIP_TONES,
  type AudioChip,
  type AudioChipTone,
  FACT_PART_KINDS,
  type FactPart,
  type FactPartKind,
  PICTURE_RANGES,
  RESOLUTIONS,
  type Resolution,
  VIDEO_CODECS,
  codecLabel,
  isResolution,
} from '@raven/core'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import { FACT_CHIP_COPY } from '@/layouts/copy'
import { Text } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { AUDIO_CHIP_COLOURS, CHIP_COLOURS, type Palette, SIZES, type Sizes } from '@/theme/appTheme'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles, themedStyles } from '@/theme/useTheme'

// Each tier's own fill, as the web's; SD keeps the theme's raised ground.
const TIER_FILLS = {
  [RESOLUTIONS.sd]: null,
  [RESOLUTIONS.p320]: CHIP_COLOURS.p320,
  [RESOLUTIONS.p480]: CHIP_COLOURS.p480,
  [RESOLUTIONS.p720]: CHIP_COLOURS.p720,
  [RESOLUTIONS.p1080]: CHIP_COLOURS.p1080,
  [RESOLUTIONS.uhd]: CHIP_COLOURS.uhd,
  [RESOLUTIONS.uhd8k]: CHIP_COLOURS.uhd8k,
} as const satisfies Record<Resolution, string | null>

// The codecs with a fill of their own; any other keeps the raised ground, as SD does.
const CODEC_FILLS: Readonly<Record<string, string>> = {
  [codecLabel(VIDEO_CODECS.hevc)]: CHIP_COLOURS.hevc,
}

// The ranges with a fill of their own; every other high range wears HDR's.
const RANGE_FILLS: Readonly<Record<string, string>> = {
  [PICTURE_RANGES.dolbyVisionOnly]: CHIP_COLOURS.dolbyVisionOnly,
  [PICTURE_RANGES.dolbyVisionDualLayer]: CHIP_COLOURS.dolbyVisionDualLayer,
}

type FillOf = (text: string) => string | null

const FILLS = {
  [FACT_PART_KINDS.resolution]: (text) => (isResolution(text) ? TIER_FILLS[text] : null),
  [FACT_PART_KINDS.codec]: (text) => CODEC_FILLS[text] ?? null,
  [FACT_PART_KINDS.range]: (text) => RANGE_FILLS[text] ?? CHIP_COLOURS.hdr,
  [FACT_PART_KINDS.text]: () => null,
} as const satisfies Record<FactPartKind, FillOf>

type LabelOf = (text: string) => string

const LABELS = {
  [FACT_PART_KINDS.resolution]: FACT_CHIP_COPY.videoResolution,
  [FACT_PART_KINDS.codec]: FACT_CHIP_COPY.videoCodec,
  [FACT_PART_KINDS.range]: (text) => text,
  [FACT_PART_KINDS.text]: (text) => text,
} as const satisfies Record<FactPartKind, LabelOf>

type ChipStylesOfProps = { colours: Palette; sizes: Sizes }

const chipStylesOf = ({ colours, sizes }: ChipStylesOfProps) =>
  StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: sizes.space1 },
    // The theme's raised ground with a hairline, as the web's glass chip on the page.
    chip: {
      paddingHorizontal: sizes.space1,
      borderRadius: sizes.radiusSm,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colours.line,
      backgroundColor: colours.raised,
    },
    text: {
      color: colours.text,
      fontSize: sizes.textXs,
      lineHeight: sizes.textXs * LINE_RATIO,
      fontWeight: 'bold',
    },
    ink: { color: CHIP_COLOURS.ink },
  })

type ChipStyles = ReturnType<typeof chipStylesOf>

const useTouchChipStyles = themedStyles((colours) => chipStylesOf({ colours, sizes: SIZES }))

const useFocusChipStyles = themedStyles((colours) => chipStylesOf({ colours, sizes: TV_SIZES }))

// Over a film, where a TV's chips are a mark in the corner rather than a fact to read down.
const PLAYER_CHIP_SIZES: Sizes = { ...TV_SIZES, textXs: tvSize(16), space1: tvSize(6) }

const usePlayerChipStyles = pictureStyles((colours) =>
  chipStylesOf({ colours, sizes: PLAYER_CHIP_SIZES }),
)

type FilledChipProps = {
  text: string
  fill: string | null
  styles: ChipStyles
  // What a screen reader says for the chip alone; null where its line is read as one.
  label: string | null
}

const FilledChip = ({ text, fill, styles, label }: FilledChipProps) => (
  <View
    accessibilityLabel={label ?? undefined}
    accessible={label !== null}
    style={[styles.chip, fill !== null && { backgroundColor: fill, borderColor: fill }]}
  >
    <Text style={[styles.text, fill !== null && styles.ink]}>{text}</Text>
  </View>
)

const labelOfPart = ({ kind, text }: FactPart): string => LABELS[kind](text)

// The chips as a control that holds them says them: "Video resolution: 4K, Dolby Vision".
export const chipWordsOf = (parts: readonly FactPart[]): string => parts.map(labelOfPart).join(', ')

type ChipProps = { part: FactPart; styles: ChipStyles; isInControl: boolean }

// One chip: a tier, HEVC or a range filled in its own colour with the dark ink, the rest on the raised ground.
const Chip = ({ part, styles, isInControl }: ChipProps) => (
  <FilledChip
    text={part.text}
    fill={FILLS[part.kind](part.text)}
    styles={styles}
    label={isInControl ? null : labelOfPart(part)}
  />
)

type FactChipRowProps = FactChipsProps & { styles: ChipStyles }

const FactChipRow = ({ parts, styles, isInControl = false, children }: FactChipRowProps) => (
  <View style={styles.row}>
    {parts.map((part) => (
      <Chip
        key={`${part.kind}:${part.text}`}
        isInControl={isInControl}
        part={part}
        styles={styles}
      />
    ))}
    {children}
  </View>
)

type FactChipsProps = {
  // The chips, as `@raven/core`'s `factParts`, `wordPart` and `pictureParts` read them.
  parts: readonly FactPart[]
  // Inside a control, which a screen reader reads as one: the control says `chipWordsOf` its chips.
  isInControl?: boolean
  // What follows the chips on their line: the words of the same facts.
  children?: ReactNode
}

/**
 * The picture's chips on a wrapping line under the thumb, as the web marks them: the resolution
 * in its tier's colour, HEVC and the range of light in theirs, the rest on the raised ground.
 */
export const TouchFactChips = (props: FactChipsProps) => (
  <FactChipRow {...props} styles={useTouchChipStyles()} />
)

// The same chips on a TV, sized to be read from the sofa.
export const FocusFactChips = ({ parts, children }: FactChipsProps) => (
  <FactChipRow parts={parts} styles={useFocusChipStyles()}>
    {children}
  </FactChipRow>
)

// The same chips in the corner of a TV's player, smaller, with how the video plays after them.
export const PlayerFactChips = ({ parts, children }: FactChipsProps) => (
  <FactChipRow parts={parts} styles={usePlayerChipStyles()}>
    {children}
  </FactChipRow>
)

// Each music chip's fill, as the web's `AudioChip` wears it; a plain one keeps the raised ground.
const AUDIO_FILLS = {
  ...AUDIO_CHIP_COLOURS,
  [AUDIO_CHIP_TONES.plain]: null,
} as const satisfies Record<AudioChipTone, string | null>

type AudioChipRowProps = { chips: readonly AudioChip[]; styles: ChipStyles; children?: ReactNode }

const AudioChipRow = ({ chips, styles, children }: AudioChipRowProps) => (
  <View style={styles.row}>
    {chips.map((chip) => (
      <FilledChip
        key={chip.kind}
        text={chip.text}
        fill={AUDIO_FILLS[chip.tone]}
        styles={styles}
        label={null}
      />
    ))}
    {children}
  </View>
)

type AudioChipsProps = {
  // The format and bit depth, as `@raven/core`'s `qualityChipsOf` reads them.
  chips: readonly AudioChip[]
  // What follows the chips on their line: the rest of the quality in words.
  children?: ReactNode
}

/**
 * A music file's format and bit depth as chips the picture's shape, each of the commonest five
 * in its own colour and the rest on the raised ground, then the line's words.
 */
export const TouchAudioChips = ({ chips, children }: AudioChipsProps) => (
  <AudioChipRow chips={chips} styles={useTouchChipStyles()}>
    {children}
  </AudioChipRow>
)

// The same chips on a TV, sized to be read from the sofa.
export const FocusAudioChips = ({ chips, children }: AudioChipsProps) => (
  <AudioChipRow chips={chips} styles={useFocusChipStyles()}>
    {children}
  </AudioChipRow>
)
