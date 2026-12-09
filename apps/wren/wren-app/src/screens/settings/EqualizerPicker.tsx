import { VISUALIZER_COPY, VISUALIZER_ORDER } from '@raven/core'
import { usePlayerPrefs } from '@raven/ui/headless'
import { Text, View } from 'react-native'

import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { CheckRow } from '@/ui/CheckRow'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  picker: { gap: SPACE.s2, paddingTop: SPACE.s4 },
  heading: { ...TYPE.metaStrong, color: colors.text },
  note: { ...TYPE.meta, color: colors.text2 },
  ruled: { borderTopColor: colors.line, borderTopWidth: SIZE.hairline },
}))

/**
 * How Now Playing's equalizer is drawn over the cover: core's five visualizers, one a row, the
 * one picked wearing a check. Five names outgrow a segmented control on a phone, so it is a list,
 * as the music libraries are.
 */
export function EqualizerPicker() {
  const styles = useStyles()
  const picked = usePlayerPrefs((prefs) => prefs.visualizer)
  const setVisualizer = usePlayerPrefs((prefs) => prefs.setVisualizer)
  return (
    <View style={styles.picker}>
      <Text style={styles.heading}>{VISUALIZER_COPY.setting}</Text>
      <Text style={styles.note}>{VISUALIZER_COPY.hint}</Text>
      <View accessibilityLabel={VISUALIZER_COPY.setting} accessibilityRole="radiogroup">
        {VISUALIZER_ORDER.map((visualizer, at) => (
          <CheckRow
            isPicked={visualizer === picked}
            key={visualizer}
            label={VISUALIZER_COPY.labels[visualizer]}
            onPress={() => setVisualizer(visualizer)}
            style={at > 0 && styles.ruled}
          />
        ))}
      </View>
    </View>
  )
}
