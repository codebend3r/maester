import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet } from 'react-native'

import {
  type PickerKit,
  type PickerProps,
  type ToolButtonProps,
  type ToolFoldProps,
  chosenLabelOf,
  pickerLabelOf,
} from '@/layouts/gridKit'
import { PICKER_LIST_COPY } from '@/layouts/copy'
import { FocusFilterFold } from '@/layouts/FilterFold.focus'
import { GridSizeRun } from '@/layouts/GridSize.focus'
import { Text } from '@/layouts/Text'
import { TvSheet, useSheetStyles } from '@/layouts/TvSheet.focus'
import { FocusToolFold } from '@/layouts/ToolFold.focus'
import { usePlateStyles } from '@/layouts/tvControls'
import { TvPill } from '@/layouts/TvPill.focus'
import { themedStyles } from '@/theme/useTheme'

// What a picker does as its list opens or closes unless told more: nothing.
const NOTHING_ON_OPEN = (): void => undefined

export type PickerListProps<K extends string> = Pick<
  PickerProps<K>,
  'label' | 'options' | 'value' | 'onChoose' | 'isOverPicture'
> & { isOpen: boolean; onClose: () => void }

/**
 * The list a TV picker opens over the screen, a sheet with the focus on the option chosen now.
 * Menu or Back closes it without choosing; over the video it is the player's dark glass.
 */
export const PickerList = <K extends string>({
  label,
  options,
  value,
  onChoose,
  isOverPicture,
  isOpen,
  onClose,
}: PickerListProps<K>) => {
  const styles = useStyles({ isOverPicture })
  const sheetStyles = useSheetStyles({ isOverPicture })
  const plateStyles = usePlateStyles({ isOverPicture })
  return (
    isOpen && (
      <TvSheet isOverPicture={isOverPicture} onClose={onClose} title={label}>
        <ScrollView contentContainerStyle={sheetStyles.options}>
          {options.map((option) => (
            <Pressable
              key={option.key}
              accessibilityLabel={option.label}
              accessibilityRole="button"
              accessibilityState={{ selected: option.key === value }}
              hasTVPreferredFocus={option.key === value}
              onPress={() => onChoose(option.key)}
              style={({ focused }) => [sheetStyles.option, focused && sheetStyles.focused]}
            >
              <Text style={[plateStyles.label, option.key === value && styles.chosen]}>
                {option.key === value ? PICKER_LIST_COPY.chosen(option.label) : option.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </TvSheet>
    )
  )
}

type UsePickerListProps<K extends string> = Omit<PickerProps<K>, 'icon'>

/**
 * What opens a TV picker's list, what the control that opens it is called aloud (`pickerLabelOf`),
 * and the props that draw the list: choosing closes the list, and `onOpenChange` hears each open
 * and close.
 */
export const usePickerList = <K extends string>({
  label,
  options,
  value,
  onChoose,
  onOpenChange = NOTHING_ON_OPEN,
  isOverPicture,
}: UsePickerListProps<K>): { open: () => void; label: string; list: PickerListProps<K> } => {
  const [isOpen, setIsOpen] = useState(false)
  const setOpen = (isOpening: boolean) => {
    setIsOpen(isOpening)
    onOpenChange(isOpening)
  }
  return {
    open: () => setOpen(true),
    label: pickerLabelOf({ label, options, value }),
    list: {
      label,
      options,
      value,
      isOverPicture,
      isOpen,
      onClose: () => setOpen(false),
      onChoose: (key) => {
        setOpen(false)
        onChoose(key)
      },
    },
  }
}

// A picker the remote drives: a pill saying what is chosen, which opens its list over the screen.
const Picker = <K extends string>(props: PickerProps<K>) => {
  const { open, label, list } = usePickerList(props)
  return (
    <>
      <TvPill
        icon={props.icon}
        label={props.label}
        onPress={open}
        spoken={label}
        value={chosenLabelOf(props)}
      />
      <PickerList {...list} />
    </>
  )
}

const ToolButton = ({ label, icon, accessibilityLabel, onPress, isOn }: ToolButtonProps) => (
  <TvPill icon={icon} isOn={isOn} label={label} onPress={onPress} spoken={accessibilityLabel} />
)

const ToolFold = ({ hasSizes = false, ...fold }: ToolFoldProps) => (
  <FocusToolFold {...fold} foot={hasSizes && <GridSizeRun />} />
)

// The toolbar on a TV: pills the remote reaches, each fold opening its panel under it.
export const focusPicker: PickerKit = {
  Picker,
  ToolButton,
  ToolFold,
  FilterFold: FocusFilterFold,
  canFilter: true,
}

const useStyles = themedStyles(() =>
  StyleSheet.create({
    chosen: { fontWeight: 'bold' },
  }),
)
