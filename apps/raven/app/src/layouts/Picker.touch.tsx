import { type ComponentRef, type ComponentType, useRef } from 'react'
import { StyleSheet, View } from 'react-native'

import { Chip } from '@/layouts/Chip.touch'
import {
  type PickerKit,
  type PickerProps,
  type ToolButtonProps,
  type ToolFoldProps,
  chosenLabelOf,
  pickerLabelOf,
} from '@/layouts/gridKit'
import { PICKER_LIST_COPY } from '@/layouts/copy'
import { LIBRARY_LAYOUTS, type LibraryLayout } from '@/layouts/libraryLayout'
import { isTabletClass } from '@/layouts/screenSizes'
import { useScreenClass } from '@/layouts/useScreenClass'
import { useLibraryLayout } from '@/layouts/useLibraryLayout'
import { SIZES } from '@/theme/appTheme'
import { type SheetAnchor, showChoice } from '@/layouts/touchSheets'

type OpenPickerSheetProps<K extends string> = Pick<
  PickerProps<K>,
  'label' | 'options' | 'onChoose' | 'isOverPicture'
> & {
  anchor: SheetAnchor
  // The option drawn in red, as the sheet marks what cannot be undone.
  destructiveKey?: K | null
  // A line under the title: why an action is not offered.
  message?: string | null
}

/**
 * Opens this device's sheet for a picker (the system's on an iPhone or iPad, as a popover
 * pointing at `anchor`'s view on an iPad; Raven's own on Android), light or dark as the theme's
 * ground is, and dark over the video.
 */
export const openPickerSheet = <K extends string>({
  label,
  options,
  onChoose,
  isOverPicture = false,
  anchor,
  destructiveKey,
  message = null,
}: OpenPickerSheetProps<K>) =>
  showChoice({
    title: label,
    message,
    options: options.map((option) => ({
      key: option.key,
      label: option.label,
      isDestructive: option.key === destructiveKey,
      onPress: () => onChoose(option.key),
    })),
    isOverPicture,
    anchor,
  })

/**
 * A picker as a chip that opens this device's sheet, on an iPad as a popover pointing at the
 * chip. Over the video the chip is the player's dark glass and the sheet is dark, whatever the
 * theme. Its word and its value show unless `isIconOnly`, which an iPad, with the room for
 * every chip's words, ignores; the spoken label says both either way.
 */
const SheetPicker = <K extends string>(props: PickerProps<K>) => {
  const chip = useRef<ComponentRef<typeof View>>(null)
  const hasRoom = isTabletClass(useScreenClass())
  const isIconOnly = !!props.isIconOnly && !hasRoom
  return (
    <Chip
      ref={chip}
      icon={props.icon}
      isOverPicture={props.isOverPicture}
      label={pickerLabelOf(props)}
      lead={isIconOnly ? null : props.label}
      onPress={() => openPickerSheet({ ...props, anchor: chip })}
      text={isIconOnly ? null : chosenLabelOf(props)}
    />
  )
}

/**
 * A picker as a run of buttons, one an option, the chosen one filled: each its option's icon
 * alone where the picker names one for it, its word otherwise, said as "View: List".
 */
const SegmentPicker = <K extends string>(props: PickerProps<K>) => (
  <View accessibilityLabel={props.label} style={styles.segments}>
    {props.options.map((option) => (
      <Chip
        key={option.key}
        icon={option.icon ?? props.icon}
        isOn={option.key === props.value}
        isOverPicture={props.isOverPicture}
        label={pickerLabelOf({ ...props, value: option.key })}
        onPress={() => props.onChoose(option.key)}
        text={option.icon === undefined ? option.label : null}
      />
    ))}
  </View>
)

// What a picker that asks for a run of buttons draws at each width: the run only with a rail's room.
const SEGMENTED_PICKERS = {
  [LIBRARY_LAYOUTS.rail]: SegmentPicker,
  [LIBRARY_LAYOUTS.pills]: SheetPicker,
  [LIBRARY_LAYOUTS.picker]: SheetPicker,
} as const satisfies Record<LibraryLayout, PickerKit['Picker']>

// A picker under the thumb: the chip, or the run of buttons where it asks for one and the window has the room.
const Picker = <K extends string>(props: PickerProps<K>) => {
  const layout = useLibraryLayout()
  const Shown = props.isSegmented ? SEGMENTED_PICKERS[layout] : SheetPicker
  return <Shown {...props} />
}

type OpenFoldSheetProps = Pick<ToolFoldProps, 'label' | 'choices'> & { anchor: SheetAnchor }

// Opens this device's sheet of a fold's choices, each ticked while it is the one in use.
export const openFoldSheet = ({ label, choices, anchor }: OpenFoldSheetProps) =>
  showChoice({
    title: label,
    message: null,
    options: choices.map((choice) => ({
      key: choice.key,
      label: choice.isOn ? PICKER_LIST_COPY.chosen(choice.label) : choice.label,
      isDestructive: false,
      onPress: choice.onPress,
    })),
    isOverPicture: false,
    anchor,
  })

/**
 * A fold's tools as one button, which opens every choice they offer in one sheet: its icon
 * alone, or with the choice in use beside it where the fold names one.
 */
const IconFold = ({ label, accessibilityLabel, icon, text, choices }: ToolFoldProps) => {
  const chip = useRef<ComponentRef<typeof View>>(null)
  return (
    <Chip
      ref={chip}
      icon={icon}
      label={accessibilityLabel}
      onPress={() => openFoldSheet({ label, choices, anchor: chip })}
      text={text ?? null}
    />
  )
}

// A fold's tools as themselves, where the screen has the room.
const SpreadFold = ({ children }: ToolFoldProps) => children

const TOOL_FOLDS = {
  [LIBRARY_LAYOUTS.rail]: SpreadFold,
  [LIBRARY_LAYOUTS.pills]: SpreadFold,
  [LIBRARY_LAYOUTS.picker]: IconFold,
} as const satisfies Record<LibraryLayout, ComponentType<ToolFoldProps>>

/**
 * A toolbar button under the thumb: its icon alone on a phone, its icon and its words on an iPad;
 * the spoken label says what it does either way.
 */
const ToolButton = ({
  icon,
  label,
  accessibilityLabel,
  onPress,
  isOn,
  isOverPicture,
}: ToolButtonProps) => {
  const hasRoom = isTabletClass(useScreenClass())
  return (
    <Chip
      icon={icon}
      isOn={isOn}
      isOverPicture={isOverPicture}
      label={accessibilityLabel}
      onPress={onPress}
      text={hasRoom ? label : null}
    />
  )
}

/**
 * A few tools that fold into one icon button on a phone-wide window, and stand as themselves on a
 * wider one, with the way the choice in use runs as a button of its own after them.
 */
const ToolFold = (props: ToolFoldProps) => {
  const Fold = TOOL_FOLDS[useLibraryLayout()]
  return (
    <>
      <Fold {...props} />
      {props.turn != null && <ToolButton {...props.turn} />}
    </>
  )
}

// The toolbar on a phone or tablet: chips that open this device's sheet.
export const touchPicker: PickerKit = {
  Picker,
  ToolButton,
  ToolFold,
  FilterFold: () => null,
  canFilter: false,
}

const styles = StyleSheet.create({
  segments: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space0 },
})
