import { type ComponentRef, type RefObject, useRef, useState } from 'react'
import {
  type AccessibilityRole,
  Pressable,
  type StyleProp,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native'

import type { IconName } from '@raven/ui/iconDrawings'

import { BODY_FONT } from '@/theme/fonts'
import { Icon } from '@raven/native'
import { Text } from '@/layouts/Text'
import { useFocusOnMount } from '@/layouts/focus'
import { useTvFormStyles } from '@/layouts/formStyles'
import { useLastFocus } from '@/stores/lastFocus'
import { TV_SIZES } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

// What a TV control does on focus unless told more: nothing beyond its own ring or growth.
export const NOTHING_ON_FOCUS = (): void => undefined

// The round end of tvOS's focused field plate: half the field's height.
const PLATE_END = TV_SIZES.controlLarge / 2

/**
 * A TV text field's frame and the input inside it. tvOS draws a focused text field as its own
 * raised plate with round ends. The input runs past the frame by those ends, which the frame
 * clips, so what shows has the frame's corners, the radius every other control has. Android's
 * text input pads itself top and bottom, which would stand it taller than the plate buttons
 * beside it, so the input sets its own.
 */
const useFieldStyles = themedStyles((colours) =>
  StyleSheet.create({
    frame: { minHeight: TV_SIZES.controlLarge, overflow: 'hidden', paddingHorizontal: 0 },
    input: {
      color: colours.text,
      fontFamily: BODY_FONT,
      fontSize: TV_SIZES.textLg,
      minHeight: TV_SIZES.controlLarge,
      paddingVertical: 0,
      marginHorizontal: -PLATE_END,
      paddingHorizontal: PLATE_END + TV_SIZES.space2,
    },
  }),
)

type TvTextFieldProps = {
  label: string
  value: string
  onChangeText: (text: string) => void
  onSubmit: (text: string) => void
  isPreferred: boolean
  onFocused?: () => void
  frameStyle?: StyleProp<ViewStyle>
} & Pick<
  TextInputProps,
  | 'autoComplete'
  | 'keyboardType'
  | 'placeholder'
  | 'placeholderTextColor'
  | 'returnKeyType'
  | 'secureTextEntry'
  | 'textContentType'
>

/**
 * A text field the remote selects, which opens the platform's own keyboard. The keyboard reports
 * the text back as it is typed; leaving it with Menu cancels the edit, and the native field goes
 * back to what it held, but no change is reported, so the field takes the text it ends editing
 * with as the truth. `isPreferred` gives it the remote as it is drawn, so a screen never opens
 * with nothing focused: Android's text input has no preferred focus, and its own `focus()`
 * opens the keyboard, so the frame asks, and the focus goes on to the input inside it.
 */
export const TvTextField = ({
  label,
  value,
  onChangeText,
  onSubmit,
  isPreferred,
  onFocused = NOTHING_ON_FOCUS,
  frameStyle,
  ...input
}: TvTextFieldProps) => {
  const [isFocused, setFocused] = useState(false)
  const frame = useRef<ComponentRef<typeof View>>(null)
  const tvFormStyles = useTvFormStyles()
  const tvFieldStyles = useFieldStyles()
  const muted = useTheme((theme) => theme.palette.muted)
  useFocusOnMount({ view: frame, isAsked: isPreferred })
  return (
    <View
      ref={frame}
      collapsable={false}
      style={[
        tvFormStyles.input,
        tvFieldStyles.frame,
        frameStyle,
        isFocused && tvFormStyles.focused,
      ]}
    >
      <TextInput
        placeholderTextColor={muted}
        {...input}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        hasTVPreferredFocus={isPreferred}
        onBlur={() => setFocused(false)}
        onChangeText={onChangeText}
        onEndEditing={({ nativeEvent }) => onChangeText(nativeEvent.text)}
        onFocus={() => {
          setFocused(true)
          onFocused()
        }}
        onSubmitEditing={({ nativeEvent }) => onSubmit(nativeEvent.text)}
        style={tvFieldStyles.input}
        value={value}
      />
    </View>
  )
}

// How much larger a large plate stands than the rest.
const LARGE_PLATE = 1.5

/**
 * A TV control's plate: the quiet fill, at least as wide as it is tall, whose edge turns to
 * the text colour while it has the focus. Over the video the fill is translucent glass, so the
 * edge stays clear until then rather than lay a second coat of it round the plate.
 */
export const usePlateStyles = themedStyles((colours) =>
  StyleSheet.create({
    plate: {
      flexDirection: 'row',
      gap: TV_SIZES.space2,
      minWidth: TV_SIZES.controlLarge,
      minHeight: TV_SIZES.controlLarge,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: TV_SIZES.space3,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
      backgroundColor: colours.quiet,
    },
    large: {
      minWidth: TV_SIZES.controlLarge * LARGE_PLATE,
      minHeight: TV_SIZES.controlLarge * LARGE_PLATE,
      borderRadius: TV_SIZES.controlLarge * LARGE_PLATE,
    },
    focused: { borderColor: colours.text },
    // A mark that is on, as the heart of a favourite: the primary fill.
    on: { backgroundColor: colours.accent },
    label: { color: colours.text, fontSize: TV_SIZES.textLg, fontWeight: '600' },
  }),
)

/**
 * What a plate shows: words, or an icon, the web's, whose tint deepens while the remote is on it,
 * or both, the icon first.
 */
type PlateFace = { text: string } | { icon: IconName } | { text: string; icon: IconName }

// A plate's own view, for a screen that moves the remote's focus to it on purpose.
export type PlateView = RefObject<ComponentRef<typeof Pressable> | null>

type PlateButtonProps = PlateFace & {
  label: string
  // The caller's hold on the plate's view, to ask the focus for it later.
  view?: PlateView
  // Half again the size, for the one control a row is built round.
  isLarge?: boolean
  accessibilityRole?: AccessibilityRole
  isPreferred?: boolean
  // Asks the remote's focus once it is drawn, for a button that appears on a screen already open.
  shouldFocusOnMount?: boolean
  isOverPicture?: boolean
  // A mark that is on, as a favourite's heart: filled in the primary tone and said as selected.
  isOn?: boolean
  onFocused?: () => void
  onBlurred?: () => void
  onPress: () => void
}

/**
 * A button on a plate, the remote's to press: its face is its `text`, its `icon` or both, `label` is
 * what it is called aloud, `isPreferred` asks the remote's focus for it as it appears, `onFocused`
 * and `onBlurred` hear each time it gets and loses the focus, `isOverPicture` gives it the
 * player's dark glass in every theme, and `isOn` fills a mark that is on.
 */
export const PlateButton = ({
  label,
  accessibilityRole = 'button',
  isPreferred = false,
  shouldFocusOnMount = false,
  isOverPicture = false,
  isOn = false,
  isLarge = false,
  view: held,
  onFocused = NOTHING_ON_FOCUS,
  onBlurred,
  onPress,
  ...face
}: PlateButtonProps) => {
  const plateStyles = usePlateStyles({ isOverPicture })
  const colour = useTheme((theme) => {
    const palette = isOverPicture ? theme.overPicture : theme.palette
    return isOn ? palette.onAccent : palette.text
  })
  const own = useRef<ComponentRef<typeof Pressable>>(null)
  const view = held ?? own
  const note = useLastFocus((state) => state.note)
  useFocusOnMount({ view, isAsked: shouldFocusOnMount })
  return (
    <Pressable
      ref={view}
      accessibilityLabel={label}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ selected: isOn }}
      hasTVPreferredFocus={isPreferred}
      onBlur={onBlurred}
      onFocus={() => {
        note(view.current)
        onFocused()
      }}
      onPress={onPress}
      style={({ focused }) => [
        plateStyles.plate,
        isLarge && plateStyles.large,
        isOn && plateStyles.on,
        focused && plateStyles.focused,
      ]}
    >
      {({ focused }) => (
        <>
          {'icon' in face && (
            <Icon
              colour={colour}
              isFocused={focused}
              name={face.icon}
              size={
                ('text' in face ? TV_SIZES.textLg : TV_SIZES.textXl) * (isLarge ? LARGE_PLATE : 1)
              }
            />
          )}
          {'text' in face && <Text style={plateStyles.label}>{face.text}</Text>}
        </>
      )}
    </Pressable>
  )
}
