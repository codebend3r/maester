import { useEffect, useRef } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TVFocusGuideView, View } from 'react-native'

import { VEGA_COPY } from '@/copy'
import { useBackPress } from '@/navigation/useBackPress'
import { type SettingsSheet, type SheetOption, useSettingsSheet } from '@/settings/sheet'
import { COLOURS, DISPLAY_FONT, RADII, SETTINGS, SPACE } from '@/theme/tokens'

type OptionRowProps = {
  option: SheetOption
  // Whether the remote is on it as the sheet opens.
  isFirstFocused: boolean
  onPress: () => void
}

const OptionRow = ({ option, isFirstFocused, onPress }: OptionRowProps) => {
  const row = useRef<View>(null)
  useEffect(() => {
    // The sheet mounts after its screen did, so it asks for the focus itself.
    if (isFirstFocused) row.current?.requestTVFocus()
  }, [isFirstFocused])
  return (
    <Pressable
      ref={row}
      accessibilityHint={option.hint ?? undefined}
      accessibilityLabel={option.label}
      accessibilityRole="button"
      accessibilityState={{ selected: option.isChosen }}
      hasTVPreferredFocus={isFirstFocused}
      onPress={onPress}
      style={({ focused }) => [styles.option, focused && styles.focused]}
    >
      <View style={styles.words}>
        <Text style={styles.label}>{option.label}</Text>
        {option.hint !== null && <Text style={styles.hint}>{option.hint}</Text>}
      </View>
      {option.isChosen && <Text style={styles.tick}>{VEGA_COPY.marks.tick}</Text>}
    </Pressable>
  )
}

type SheetViewProps = { sheet: SettingsSheet }

const SheetView = ({ sheet }: SheetViewProps) => {
  const { title, note, options } = sheet
  const close = useSettingsSheet((state) => state.close)
  useBackPress({ isActive: true, onBack: close })
  const startsOn = Math.max(
    0,
    options.findIndex(({ isChosen }) => isChosen),
  )
  const choose = (option: SheetOption) => {
    option.onChoose()
    // What was picked may ask something first, in a sheet of its own in this one's place.
    if (useSettingsSheet.getState().sheet === sheet) close()
  }
  return (
    <View style={styles.scrim}>
      <TVFocusGuideView
        style={styles.drawer}
        trapFocusUp
        trapFocusDown
        trapFocusLeft
        trapFocusRight
      >
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {note !== null && <Text style={styles.note}>{note}</Text>}
          <View style={styles.options}>
            {options.map((option, index) => (
              <OptionRow
                key={option.key}
                isFirstFocused={index === startsOn}
                onPress={() => choose(option)}
                option={option}
              />
            ))}
          </View>
        </ScrollView>
      </TVFocusGuideView>
    </View>
  )
}

/**
 * The drawer a setting's choices stand in, at the right over the dimmed page, with what each
 * means under it and a tick on the one in use, where the remote starts. The focus stays inside
 * it; choosing closes it, and Back closes it with nothing changed.
 */
export const SheetDrawer = () => {
  const sheet = useSettingsSheet((state) => state.sheet)
  return sheet !== null && <SheetView key={sheet.title} sheet={sheet} />
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'flex-end',
    backgroundColor: COLOURS.scrim,
  },
  drawer: {
    flex: 1,
    width: SETTINGS.drawer.width,
    backgroundColor: COLOURS.canopyHi,
  },
  body: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: SPACE.large,
    paddingVertical: SPACE.edge,
    paddingHorizontal: SETTINGS.drawer.across,
  },
  title: {
    paddingHorizontal: SETTINGS.group.inset,
    color: COLOURS.bark,
    fontFamily: DISPLAY_FONT,
    fontSize: SETTINGS.title,
  },
  note: {
    paddingHorizontal: SETTINGS.group.inset,
    color: COLOURS.birch,
    fontSize: SETTINGS.row.hint,
  },
  options: {
    gap: 1,
    borderRadius: RADII.panel,
    backgroundColor: COLOURS.hairline,
    overflow: 'hidden',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.medium,
    minHeight: SETTINGS.row.height,
    paddingVertical: SPACE.medium,
    paddingHorizontal: SETTINGS.row.across,
    borderWidth: SETTINGS.ring,
    borderColor: 'transparent',
    backgroundColor: COLOURS.canopy,
  },
  focused: {
    borderRadius: RADII.panel,
    borderColor: COLOURS.bark,
    backgroundColor: COLOURS.mossHi,
  },
  words: { flex: 1, gap: SPACE.small },
  label: { color: COLOURS.bark, fontSize: SETTINGS.row.label },
  hint: { color: COLOURS.lichen, fontSize: SETTINGS.row.hint },
  tick: { color: COLOURS.bark, fontSize: SETTINGS.row.value },
})
