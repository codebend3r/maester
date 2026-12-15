import type { AudioQuality } from '@raven/core'
import { type AudioChipLook, audioChipLookOf, qualityViewOf } from '@raven/wren'
import { Text, View } from 'react-native'

import type { WrenKitTokens } from '@/theme/kitTokens'
import type { ThemedStyles, WrenTheme } from '@/theme/wrenTheming'

type CreateQualityChipsProps = {
  themedStyles: ThemedStyles
  useWrenTheme: () => WrenTheme
  tokens: WrenKitTokens['chips']
}

type QualityChipsProps = {
  // The format and quality of what is playing.
  quality: AudioQuality
}

/**
 * The format and quality of what is playing at an app's sizes, as every Wren says it: a chip for
 * the format, one for a lossless file's bit depth, each in its own colour, then the rest as quiet
 * words, heard once as one sentence.
 */
export const createQualityChips = ({
  themedStyles,
  useWrenTheme,
  tokens,
}: CreateQualityChipsProps) => {
  const useStyles = themedStyles(({ colors }) => ({
    quality: { alignItems: 'center', flexDirection: 'row', gap: tokens.looseGap },
    chips: { flexDirection: 'row', gap: tokens.tightGap },
    chip: {
      alignItems: 'center',
      borderRadius: tokens.radius,
      borderWidth: tokens.edge,
      flexDirection: 'row',
      gap: tokens.tightGap,
      paddingHorizontal: tokens.looseGap,
    },
    chipText: tokens.label,
    dot: { borderRadius: tokens.dot.radius, height: tokens.dot.size, width: tokens.dot.size },
    facts: { ...tokens.facts, color: colors.text3, flexShrink: 1 },
  }))

  type ChipProps = { look: AudioChipLook; styles: ReturnType<typeof useStyles> }

  const Chip = ({ look, styles }: ChipProps) => (
    <View style={[styles.chip, { backgroundColor: look.wash, borderColor: look.edge }]}>
      {look.dot !== null && <View style={[styles.dot, { backgroundColor: look.dot }]} />}
      <Text style={[styles.chipText, { color: look.ink }]}>{look.text}</Text>
    </View>
  )

  return function QualityChips({ quality }: QualityChipsProps) {
    const styles = useStyles()
    const { name, colors } = useWrenTheme()
    const { chips, facts, label } = qualityViewOf(quality)
    return (
      <View accessibilityLabel={label} accessible style={styles.quality}>
        <View style={styles.chips}>
          {chips.map((chip) => (
            <Chip
              key={chip.kind}
              look={audioChipLookOf({ chip, theme: name, colors })}
              styles={styles}
            />
          ))}
        </View>
        {facts !== null && (
          <Text numberOfLines={1} style={styles.facts}>
            {facts}
          </Text>
        )}
      </View>
    )
  }
}
