import { useState } from 'react'
import { type GestureResponderEvent, StyleSheet, View } from 'react-native'

import type { SettingsSliderProps } from '@/layouts/settingsKit'
import { useTouchLook } from '@/layouts/settingsLook.touch'
import { SettingsWords } from '@/layouts/settingsParts.touch'
import {
  ADJUST_ACTIONS,
  adjustWayOf,
  shareOf,
  steppedValue,
  valueAt,
} from '@/layouts/settingsValue'
import { Text } from '@/layouts/Text'
import { SIZES } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

// How tall the track is to a finger, and how wide it stands beside a tablet's words.
const TOUCH_HEIGHT = 32
const TABLET_TRACK = 160

const TRACK_HEIGHT = 4
const THUMB = 20

type TrackProps = Omit<SettingsSliderProps, 'onChange' | 'hint'> & {
  // Each place the finger passes, shown but not kept yet.
  onDraft: (value: number | null) => void
  // Where the finger let go, which is what is kept.
  onCommit: (value: number) => void
}

/**
 * The line a finger moves the value along. What it passes only shows; letting go keeps it, and a
 * page that takes the touch back to scroll keeps what was set before.
 */
const Track = ({ label, range, step, value, format, onDraft, onCommit }: TrackProps) => {
  const [width, setWidth] = useState(0)
  const styles = useStyles()
  const room = Math.max(0, width - THUMB)
  const placeOf = ({ nativeEvent }: GestureResponderEvent) =>
    valueAt({ x: nativeEvent.locationX - THUMB / 2, width: room, range })
  const share = shareOf({ value, range })
  return (
    <View
      accessible
      accessibilityActions={ADJUST_ACTIONS}
      accessibilityLabel={label}
      accessibilityRole="adjustable"
      accessibilityValue={{ min: range.min, max: range.max, now: value, text: format(value) }}
      onAccessibilityAction={({ nativeEvent }) => {
        const way = adjustWayOf(nativeEvent.actionName)
        if (way !== null) onCommit(steppedValue({ value, way, step, range }))
      }}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      onResponderGrant={(event) => onDraft(placeOf(event))}
      onResponderMove={(event) => onDraft(placeOf(event))}
      onResponderRelease={(event) => onCommit(placeOf(event))}
      onResponderTerminate={() => onDraft(null)}
      onStartShouldSetResponder={() => true}
      style={styles.track}
      // The words beside it say the same name, so an end to end flow finds the track by its id.
      testID={label}
    >
      <View pointerEvents="none" style={styles.line}>
        <View style={[styles.filled, { width: share * room + THUMB / 2 }]} />
      </View>
      <View pointerEvents="none" style={[styles.thumb, { left: share * room }]} />
    </View>
  )
}

/**
 * A number set along a track: on a phone the track runs the row's width between the words and the
 * sentence under them, on a tablet it stands at the row's end.
 */
export const SettingsSlider = ({ hint, onChange, ...slider }: SettingsSliderProps) => {
  const { styles: row, isTablet } = useTouchLook()
  const styles = useStyles()
  const [draft, setDraft] = useState<number | null>(null)
  const shown = draft ?? slider.value
  const track = (
    <Track
      {...slider}
      onCommit={(value) => {
        setDraft(null)
        onChange(value)
      }}
      onDraft={setDraft}
      value={shown}
    />
  )
  const words = <Text style={[row.value, styles.figure]}>{slider.format(shown)}</Text>
  return (
    <View style={[row.edge, row.row, !isTablet && row.stacked]}>
      <View style={[row.line, isTablet && styles.grow]}>
        <SettingsWords hint={isTablet ? hint : null} label={slider.label} />
        {isTablet && <View style={styles.beside}>{track}</View>}
        {words}
      </View>
      {!isTablet && track}
      {!isTablet && !!hint && <Text style={row.hint}>{hint}</Text>}
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    grow: { flex: 1 },
    beside: { width: TABLET_TRACK },
    figure: { minWidth: SIZES.space8, fontVariant: ['tabular-nums'] },
    track: { height: TOUCH_HEIGHT, justifyContent: 'center' },
    line: {
      height: TRACK_HEIGHT,
      borderRadius: SIZES.radiusPill,
      overflow: 'hidden',
      backgroundColor: colours.track,
    },
    filled: { height: TRACK_HEIGHT, backgroundColor: colours.text },
    thumb: {
      position: 'absolute',
      width: THUMB,
      height: THUMB,
      borderRadius: SIZES.radiusPill,
      backgroundColor: colours.text,
    },
  }),
)
