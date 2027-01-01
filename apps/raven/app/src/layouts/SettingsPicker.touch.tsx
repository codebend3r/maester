import { Icon } from '@raven/native'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { SheetFrame } from '@/layouts/DrawnSheet.touch'
import type { SettingsChoiceProps, SettingsOption } from '@/layouts/settingsKit'
import { ROW_ICONS, useTouchLook } from '@/layouts/settingsLook.touch'
import { SettingsCard } from '@/layouts/settingsParts'
import { SettingsWords } from '@/layouts/settingsParts.touch'
import { APP_ICONS } from '@/theme/icons'
import { useTheme } from '@/theme/useTheme'

type OptionRowProps<K extends string> = {
  option: SettingsOption<K>
  isChosen: boolean
  onPress: () => void
}

const OptionRow = <K extends string>({ option, isChosen, onPress }: OptionRowProps<K>) => {
  const { styles } = useTouchLook()
  const text = useTheme((theme) => theme.palette.text)
  return (
    <Pressable
      accessibilityHint={option.hint ?? undefined}
      accessibilityLabel={option.label}
      accessibilityRole="button"
      accessibilityState={{ selected: isChosen }}
      onPress={onPress}
      style={({ pressed }) => [styles.edge, styles.row, pressed && styles.pressed]}
    >
      {option.dot !== undefined && <View style={[styles.dot, { backgroundColor: option.dot }]} />}
      <SettingsWords hint={option.hint} label={option.label} />
      {isChosen && <Icon colour={text} name={APP_ICONS.check} size={ROW_ICONS.button} />}
    </Pressable>
  )
}

type SettingsPickerProps<K extends string> = Pick<
  SettingsChoiceProps<K>,
  'label' | 'options' | 'value' | 'onChoose'
> & { onClose: () => void }

/**
 * What a setting can be, in a sheet up from the foot: each choice with what it means under it and
 * a check at the one set now. The system's action sheet has no room for a second line, so Raven
 * draws its own. Choosing closes it, as the scrim behind it and Back do.
 */
export const SettingsPicker = <K extends string>({
  label,
  options,
  value,
  onChoose,
  onClose,
}: SettingsPickerProps<K>) => {
  const { styles } = useTouchLook()
  return (
    <SheetFrame isOverPicture={false} message={null} onClose={onClose} title={label}>
      <ScrollView style={sheetStyles.scroll}>
        <SettingsCard styles={styles}>
          {options.map((option) => (
            <OptionRow
              key={option.key}
              isChosen={option.key === value}
              onPress={() => {
                onClose()
                onChoose(option.key)
              }}
              option={option}
            />
          ))}
        </SettingsCard>
      </ScrollView>
    </SheetFrame>
  )
}

const sheetStyles = StyleSheet.create({ scroll: { flexGrow: 0, flexShrink: 1 } })
