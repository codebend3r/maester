import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { type PickerListProps, usePickerList } from '@/layouts/Picker.focus'
import { PillButton, useInk } from '@/layouts/PlayerButtons.dpad'
import { FRAME_EDGES } from '@/layouts/PlayerChromeStyles.dpad'
import type { TrackPicker } from '@/layouts/playerKit'
import { Text } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles } from '@/theme/useTheme'

// As narrow as its words, between these, so a short list stays a small panel over the picture.
const MENU_WIDTHS = { least: tvSize(280), most: tvSize(720) } as const

const OPTION_HEIGHT = tvSize(44)
const OPTION_TEXT = tvSize(19)
const TITLE_TEXT = tvSize(17)
const CHECK_SIZE = tvSize(22)

type PlayerMenuProps = Omit<PickerListProps<string>, 'isOverPicture'> & {
  // How far the bar reaches up from the bottom of the screen, which the menu stands on.
  foot: number
}

/**
 * The list a setting on the d-pad player's bar opens: a small panel just above the bar, at the
 * right where the settings are, with the picture left clear beside it. The remote starts on what
 * is picked now, which wears a check; Menu or Back closes it without choosing.
 */
const PlayerMenu = ({
  label,
  options,
  value,
  onChoose,
  isOpen,
  onClose,
  foot,
}: PlayerMenuProps) => {
  const styles = useStyles()
  const inkOf = useInk()
  return (
    isOpen && (
      <Modal transparent visible onRequestClose={onClose}>
        <View style={[styles.slot, { paddingBottom: foot }]}>
          <View accessibilityLabel={label} style={styles.panel}>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
              {label}
            </Text>
            <ScrollView style={styles.list}>
              {options.map((option) => (
                <Pressable
                  key={option.key}
                  accessibilityLabel={option.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: option.key === value }}
                  hasTVPreferredFocus={option.key === value}
                  onPress={() => onChoose(option.key)}
                  style={({ focused }) => [styles.option, focused && styles.focused]}
                >
                  {({ focused }) => (
                    <>
                      <Text numberOfLines={1} style={[styles.words, { color: inkOf(focused) }]}>
                        {option.label}
                      </Text>
                      <View style={styles.check}>
                        {option.key === value && (
                          <Icon colour={inkOf(focused)} name={APP_ICONS.check} size={CHECK_SIZE} />
                        )}
                      </View>
                    </>
                  )}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    )
  )
}

type TrackButtonProps = {
  icon: IconName
  label: string
  picker: TrackPicker
  onPicking: (isPicking: boolean) => void
  // How far the bar reaches up from the bottom of the screen, which the list stands on.
  foot: number
}

// A setting as an icon and what is picked now, said with its name, opening its list over the bar.
export const TrackButton = ({ icon, label, picker, onPicking, foot }: TrackButtonProps) => {
  const {
    open,
    label: said,
    list,
  } = usePickerList({
    ...picker,
    label,
    onOpenChange: onPicking,
  })
  return (
    <>
      <PillButton icon={icon} label={said} onPress={open} text={picker.choice ?? label} />
      <PlayerMenu {...list} foot={foot} />
    </>
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    slot: {
      flex: 1,
      alignItems: 'flex-end',
      justifyContent: 'flex-end',
      paddingTop: FRAME_EDGES.top,
      paddingHorizontal: FRAME_EDGES.side,
    },
    panel: {
      flexShrink: 1,
      minWidth: MENU_WIDTHS.least,
      maxWidth: MENU_WIDTHS.most,
      gap: TV_SIZES.space0,
      padding: TV_SIZES.space1,
      borderRadius: TV_SIZES.radius,
      backgroundColor: colours.ground,
    },
    // As tall as its options, up to the room there is; a ScrollView left to itself fills the screen.
    list: { flexGrow: 0 },
    title: {
      paddingHorizontal: TV_SIZES.space2,
      paddingVertical: TV_SIZES.space0,
      color: colours.muted,
      fontSize: TITLE_TEXT,
      lineHeight: TITLE_TEXT * LINE_RATIO,
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: TV_SIZES.space3,
      height: OPTION_HEIGHT,
      paddingHorizontal: TV_SIZES.space2,
      borderRadius: TV_SIZES.radius,
    },
    focused: { backgroundColor: colours.text },
    words: {
      flexShrink: 1,
      fontSize: OPTION_TEXT,
      lineHeight: OPTION_TEXT * LINE_RATIO,
    },
    // Kept as wide on every row, so no label moves as the pick does.
    check: { width: CHECK_SIZE },
  }),
)
