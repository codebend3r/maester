import { PIN_LIST_COPY } from '@raven/ui/headless'
import { StyleSheet, View, useWindowDimensions } from 'react-native'

import { RowIconButton } from '@/layouts/SettingsButtons.touch'
import type { SettingsPin, SettingsPinsProps } from '@/layouts/settingsKit'
import { useTouchLook } from '@/layouts/settingsLook.touch'
import { SettingsWords } from '@/layouts/settingsParts.touch'
import { SortableList } from '@/layouts/SortableList.touch'
import { linesHeightOf } from '@/layouts/textHeights'
import { useSettingsDrag } from '@/stores/settingsDrag'
import { SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { useTheme } from '@/theme/useTheme'

type PinRowProps = { pin: SettingsPin; onUnpin: (key: string) => void }

const PinRow = ({ pin, onUnpin }: PinRowProps) => {
  const { styles } = useTouchLook()
  const muted = useTheme((theme) => theme.palette.muted)
  return (
    <View style={[styles.edge, styles.row, pinStyles.row]}>
      <SettingsWords hint={pin.serverName} label={pin.name} />
      <RowIconButton
        colour={muted}
        icon={APP_ICONS.close}
        name={PIN_LIST_COPY.unpinName(pin.name)}
        onPress={() => onUnpin(pin.key)}
      />
    </View>
  )
}

/**
 * The pinned libraries under the thumb: held by its grip a row lifts and is dragged to its place,
 * which a screen reader does with Move up and Move down, and its cross unpins it.
 */
export const SettingsPins = ({ pins, onMove, onUnpin }: SettingsPinsProps) => {
  const { scale } = useTouchLook()
  const { fontScale } = useWindowDimensions()
  const setDragging = useSettingsDrag((state) => state.setDragging)
  const rowHeight = Math.max(
    scale.rowMin,
    linesHeightOf({ sizes: [scale.label, scale.hint], fontScale }) + scale.rowY * 2,
  )
  return (
    <SortableList
      gap={0}
      isHandleFirst
      keyOf={(pin) => pin.key}
      movableCount={pins.length}
      onDragChange={setDragging}
      onMove={onMove}
      pinnedCount={0}
      renderRow={(pin) => <PinRow onUnpin={onUnpin} pin={pin} />}
      rowHeight={rowHeight}
      rows={pins}
    />
  )
}

// A row fills the height the list gives it, its words starting after the grip and its cross at the edge.
const pinStyles = StyleSheet.create({
  row: {
    height: '100%',
    minHeight: 0,
    paddingVertical: 0,
    paddingLeft: SIZES.space0,
    paddingRight: SIZES.space0,
  },
})
