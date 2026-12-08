import type { AudioQuality } from '@raven/core'
import { Text, View } from 'react-native'

import { type AudioChipLook, audioChipLookOf, qualityViewOf } from '@raven/wren'
import { FONTS } from '@/theme/tvFonts'
import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/tvTokens'
import { themedStyles, useWrenTheme } from '@/theme/wrenTheme'

const useStyles = themedStyles(({ colors }) => ({
  quality: { alignItems: 'center', flexDirection: 'row', gap: SPACE.s2 },
  chips: { flexDirection: 'row', gap: SPACE.s1 },
  chip: {
    alignItems: 'center',
    borderRadius: RADIUS.thumb,
    borderWidth: SIZE.focusRing / 2,
    flexDirection: 'row',
    gap: SPACE.s1,
    paddingHorizontal: SPACE.s2,
  },
  chipText: { ...TYPE.meta, fontFamily: FONTS.bodySemiBold },
  dot: { borderRadius: RADIUS.pill, height: SIZE.chipDot, width: SIZE.chipDot },
  facts: { ...TYPE.meta, color: colors.text3, flexShrink: 1 },
}))

type ChipProps = { look: AudioChipLook; styles: ReturnType<typeof useStyles> }

const Chip = ({ look, styles }: ChipProps) => (
  <View style={[styles.chip, { backgroundColor: look.wash, borderColor: look.edge }]}>
    {look.dot !== null && <View style={[styles.dot, { backgroundColor: look.dot }]} />}
    <Text style={[styles.chipText, { color: look.ink }]}>{look.text}</Text>
  </View>
)

type QualityChipsProps = {
  // The format and quality of what is playing.
  quality: AudioQuality
}

/**
 * The format and quality of what is playing, as every Wren says it: a chip for the format, one
 * for a lossless file's bit depth, each in its own colour, then the rest as quiet words, heard
 * once as one sentence.
 */
export function QualityChips({ quality }: QualityChipsProps) {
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
