import { Pressable, StyleSheet, View } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { Text } from '@/layouts/Text'
import { FocusToolFold } from '@/layouts/ToolFold.focus'
import { GRID_SIZE_COPY } from '@/layouts/copy'
import { foldLabelOf } from '@/layouts/gridKit'
import { GRID_SIZES, type GridSize, useAppPrefs } from '@/stores/appPrefs'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

const SIZES_OFFERED = Object.values(GRID_SIZES)

type UseGridSize = { size: GridSize; choose: (size: GridSize) => void }

// The size every grid on this TV draws its cards at, one choice for them all.
const useGridSize = (): UseGridSize => {
  const size = useAppPrefs((prefs) => prefs.gridSize)
  const change = useAppPrefs((prefs) => prefs.change)
  return { size, choose: (gridSize) => change({ gridSize }) }
}

// The cards' size as a pill of its own, on a page with no View to hold it.
export const GridSizeFold = () => {
  const { size, choose } = useGridSize()
  return (
    <FocusToolFold
      accessibilityLabel={foldLabelOf({
        label: GRID_SIZE_COPY.label,
        values: [GRID_SIZE_COPY.sizes[size]],
      })}
      choices={SIZES_OFFERED.map((each) => ({
        key: each,
        label: GRID_SIZE_COPY.sizes[each],
        isOn: each === size,
        onPress: () => choose(each),
      }))}
      icon={APP_ICONS.grid}
      label={GRID_SIZE_COPY.label}
    />
  )
}

// The cards' size as a run of buttons at the foot of a library's View.
export const GridSizeRun = () => {
  const styles = useStyles()
  const { size, choose } = useGridSize()
  return (
    <View style={styles.sizes}>
      <Text style={styles.label}>{GRID_SIZE_COPY.label}</Text>
      <FocusBand>
        <View accessibilityLabel={GRID_SIZE_COPY.label} style={styles.run}>
          {SIZES_OFFERED.map((each) => (
            <Pressable
              key={each}
              accessibilityLabel={GRID_SIZE_COPY.sizes[each]}
              accessibilityRole="button"
              accessibilityState={{ selected: each === size }}
              onPress={() => choose(each)}
              style={({ focused }) => [
                styles.step,
                each === size && styles.on,
                focused && styles.focused,
              ]}
            >
              {({ focused }) => (
                <Text style={[styles.word, focused && styles.focusedWord]}>
                  {GRID_SIZE_COPY.sizes[each]}
                </Text>
              )}
            </Pressable>
          ))}
        </View>
      </FocusBand>
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    sizes: {
      gap: TV_SIZES.space2,
      paddingTop: TV_SIZES.space3,
      borderTopWidth: tvSize(1),
      borderTopColor: colours.line,
    },
    label: { color: colours.muted, fontSize: tvSize(22) },
    run: {
      flexDirection: 'row',
      padding: TV_SIZES.space0,
      borderRadius: TV_SIZES.radiusLg,
      backgroundColor: colours.quiet,
    },
    step: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: tvSize(52),
      borderRadius: TV_SIZES.radius,
    },
    on: { backgroundColor: colours.line },
    focused: { backgroundColor: colours.text },
    word: { color: colours.text, fontSize: tvSize(24), fontWeight: '600' },
    focusedWord: { color: colours.ground },
  }),
)
