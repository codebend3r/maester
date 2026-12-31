import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { type ComponentRef, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { Text } from '@/layouts/Text'
import type { PlateView } from '@/layouts/tvControls'
import { useLastFocus } from '@/stores/lastFocus'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

const PILL_HEIGHT = tvSize(60)

const PILL_ICON = tvSize(28)

type PillFaceProps = {
  icon: IconName
  // What the control is: "Sort". Left out, the pill is its icon alone.
  label?: string
  // What it is set to now: "Date added".
  value?: string | null
  // How that runs: "Newest first".
  note?: string | null
  isFocused: boolean
  isOn?: boolean
}

// What a pill draws: light, with dark words, while the remote is on it.
export const PillFace = ({
  icon,
  label,
  value = null,
  note = null,
  isFocused,
  isOn = false,
}: PillFaceProps) => {
  const styles = usePillStyles()
  const ink = useTheme(({ palette }) => {
    if (isFocused) return palette.ground
    return isOn ? palette.onAccent : palette.text
  })
  // The label gives way to the value beside it; alone, it is what the pill says.
  const quiet = isFocused ? styles.focusedQuiet : styles.quiet
  return (
    <View style={[styles.face, isOn && styles.on, isFocused && styles.focused]}>
      <Icon colour={ink} name={icon} size={PILL_ICON} />
      {label !== undefined && (
        <Text style={[styles.word, value === null ? { color: ink } : quiet]}>{label}</Text>
      )}
      {value !== null && <Text style={[styles.word, { color: ink }]}>{value}</Text>}
      {note !== null && <Text style={[styles.word, quiet]}>{note}</Text>}
    </View>
  )
}

type TvPillProps = Omit<PillFaceProps, 'isFocused'> & {
  // What it is called aloud: "Sort: Title, A to Z".
  spoken: string
  // The caller's hold on the pill's view, to measure it or ask the focus for it.
  view?: PlateView
  onPress: () => void
}

// A control of a TV page's top row, the remote's to press.
export const TvPill = ({ spoken, view: held, onPress, ...face }: TvPillProps) => {
  const own = useRef<ComponentRef<typeof Pressable>>(null)
  const view = held ?? own
  const note = useLastFocus((state) => state.note)
  return (
    <Pressable
      ref={view}
      accessibilityLabel={spoken}
      accessibilityRole="button"
      accessibilityState={{ selected: !!face.isOn }}
      onFocus={() => note(view.current)}
      onPress={onPress}
    >
      {({ focused }) => <PillFace {...face} isFocused={focused} />}
    </Pressable>
  )
}

const usePillStyles = themedStyles((colours) =>
  StyleSheet.create({
    face: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: TV_SIZES.space2,
      minWidth: PILL_HEIGHT,
      minHeight: PILL_HEIGHT,
      paddingHorizontal: TV_SIZES.space3,
      borderRadius: TV_SIZES.radiusLg,
      backgroundColor: colours.quiet,
    },
    on: { backgroundColor: colours.accent },
    focused: { backgroundColor: colours.text },
    word: { fontSize: tvSize(24), fontWeight: '600' },
    quiet: { color: colours.muted },
    focusedQuiet: { color: colours.ground, opacity: 0.7 },
  }),
)
