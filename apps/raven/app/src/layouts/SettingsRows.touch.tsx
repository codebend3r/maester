import { Icon } from '@raven/native'
import { keyboardFor } from '@raven/native/headless'
import { useState } from 'react'
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native'

import { RowButton, RowMenu } from '@/layouts/SettingsButtons.touch'
import { SettingsPicker } from '@/layouts/SettingsPicker.touch'
import { ROW_ICONS, useTouchLook } from '@/layouts/settingsLook.touch'
import type {
  SettingsActionProps,
  SettingsChoiceProps,
  SettingsFactProps,
  SettingsFieldProps,
  SettingsItemProps,
  SettingsLinkProps,
  SettingsToggleProps,
  SettingsUsageProps,
} from '@/layouts/settingsKit'
import { SettingsWords } from '@/layouts/settingsParts.touch'
import { chosenOptionOf, spokenRowOf } from '@/layouts/settingsValue'
import { Text } from '@/layouts/Text'
import { SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { themedStyles, useTheme } from '@/theme/useTheme'

// A setting turned on and off with the system's own switch.
export const SettingsToggle = ({
  label,
  hint,
  isOn,
  isDisabled = false,
  onToggle,
}: SettingsToggleProps) => {
  const { styles } = useTouchLook()
  const { quiet, accent } = useTheme((theme) => theme.palette)
  return (
    <View style={[styles.edge, styles.row]}>
      <SettingsWords hint={hint} label={label} />
      <Switch
        accessibilityHint={hint ?? undefined}
        accessibilityLabel={label}
        accessibilityRole="switch"
        disabled={isDisabled}
        ios_backgroundColor={quiet}
        onValueChange={onToggle}
        trackColor={{ false: quiet, true: accent }}
        value={isOn}
      />
    </View>
  )
}

/**
 * A setting with more than two answers: its name and what is chosen now, which opens every choice
 * with what it means. A phone sets the sentence under both, across the whole row.
 */
export const SettingsChoice = <K extends string>(props: SettingsChoiceProps<K>) => {
  const { label, hint, options, value, isDisabled = false } = props
  const { styles, isTablet } = useTouchLook()
  const muted = useTheme((theme) => theme.palette.muted)
  const [isOpen, setOpen] = useState(false)
  const chosen = chosenOptionOf({ options, value })
  const words = chosen?.label ?? ''
  const dot = chosen?.dot ?? null
  return (
    <>
      <Pressable
        accessibilityHint={hint ?? undefined}
        accessibilityLabel={spokenRowOf({ label, value: words })}
        accessibilityRole="button"
        accessibilityState={{ disabled: isDisabled }}
        disabled={isDisabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.edge,
          styles.row,
          styles.stacked,
          rowStyles.centred,
          pressed && styles.pressed,
          isDisabled && styles.off,
        ]}
      >
        <View style={styles.line}>
          <SettingsWords hint={isTablet ? hint : null} label={label} />
          <View style={styles.end}>
            {dot !== null && <View style={[styles.dot, { backgroundColor: dot }]} />}
            <Text style={styles.value}>{words}</Text>
            <Icon colour={muted} name={APP_ICONS.next} size={ROW_ICONS.chevron} />
          </View>
        </View>
        {!isTablet && !!hint && <Text style={styles.hint}>{hint}</Text>}
      </Pressable>
      {isOpen && <SettingsPicker {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

// A fact read, not set: a row laid out as a setting is, that nothing presses.
export const SettingsFact = ({ label, hint, value, isCode = false }: SettingsFactProps) => {
  const { styles } = useTouchLook()
  return (
    <View
      accessibilityLabel={spokenRowOf({ label, value })}
      accessible
      style={[styles.edge, styles.row]}
    >
      <SettingsWords hint={hint} label={label} />
      <View style={styles.end}>
        <Text style={[styles.value, isCode && styles.code]}>{value}</Text>
      </View>
    </View>
  )
}

// A row that opens a page, with what it stands at and a chevron at its end.
export const SettingsLink = ({ label, hint, value, onPress }: SettingsLinkProps) => {
  const { styles } = useTouchLook()
  const muted = useTheme((theme) => theme.palette.muted)
  return (
    <Pressable
      accessibilityHint={hint ?? undefined}
      accessibilityLabel={spokenRowOf({ label, value })}
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [styles.edge, styles.row, pressed && styles.pressed]}
    >
      <SettingsWords hint={hint} label={label} />
      <View style={styles.end}>
        <Text style={styles.value}>{value}</Text>
        <Icon colour={muted} name={APP_ICONS.next} size={ROW_ICONS.chevron} />
      </View>
    </Pressable>
  )
}

// A row with its one button at its end; with no name of its own, the button alone stands there.
export const SettingsAction = ({ label, hint, button }: SettingsActionProps) => {
  const { styles } = useTouchLook()
  return (
    <View style={[styles.edge, styles.row, label === null && rowStyles.atEnd]}>
      {label !== null && <SettingsWords hint={hint} label={label} />}
      <RowButton {...button} />
    </View>
  )
}

// One of a list, with what it is and what can be done to it at its end.
export const SettingsItem = ({
  label,
  hint,
  mark = null,
  tag = null,
  value = null,
  button = null,
  menu = null,
}: SettingsItemProps) => {
  const { styles } = useTouchLook()
  return (
    <View style={[styles.edge, styles.row]}>
      <SettingsWords hint={hint} label={label} mark={mark} />
      <View style={styles.end}>
        {tag !== null && (
          <View style={styles.tag}>
            <Text style={styles.tagName}>{tag}</Text>
          </View>
        )}
        {value !== null && <Text style={styles.mutedValue}>{value}</Text>}
        {button !== null && <RowButton {...button} />}
        {menu !== null && <RowMenu {...menu} title={label} />}
      </View>
    </View>
  )
}

// What a field with no button and no press of its own does as the keyboard says done: nothing.
const NOTHING_ON_SUBMIT = (): void => undefined

/**
 * A setting that is typed: on a phone the field runs the row's width under its words, on a tablet
 * it stands at the row's end, its button beside it in both.
 */
export const SettingsField = ({
  label,
  hint,
  value,
  onChangeText,
  onSubmit = NOTHING_ON_SUBMIT,
  button = null,
  placeholder,
  isSecret = false,
  isNumber = false,
}: SettingsFieldProps) => {
  const { styles, isTablet } = useTouchLook()
  const muted = useTheme((theme) => theme.palette.muted)
  return (
    <View style={[styles.edge, styles.row, !isTablet && styles.stacked]}>
      <View style={isTablet ? [styles.line, rowStyles.half] : rowStyles.words}>
        <SettingsWords hint={hint} label={label} />
      </View>
      <View style={[styles.line, rowStyles.typed, isTablet && rowStyles.half]}>
        <TextInput
          accessibilityHint={hint ?? undefined}
          accessibilityLabel={label}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect={false}
          keyboardType={keyboardFor({ isSecret, isEmail: false, isNumber })}
          onChangeText={onChangeText}
          onSubmitEditing={({ nativeEvent }) => onSubmit(nativeEvent.text)}
          placeholder={placeholder}
          placeholderTextColor={muted}
          returnKeyType="done"
          secureTextEntry={isSecret}
          style={styles.field}
          value={value}
        />
        {button !== null && <RowButton {...button} onPress={() => onSubmit(value)} />}
      </View>
    </View>
  )
}

// What the downloads take beside what is free, over a bar as full as the two make it.
export const SettingsUsage = ({ used, free, share }: SettingsUsageProps) => {
  const { styles } = useTouchLook()
  const barStyles = useBarStyles()
  return (
    <View style={[styles.edge, styles.row, styles.stacked, barStyles.usage]}>
      <View style={styles.line}>
        <Text style={[styles.label, styles.words]}>{used}</Text>
        {free !== null && <Text style={styles.mutedValue}>{free}</Text>}
      </View>
      <View style={barStyles.bar}>
        <View style={[barStyles.filled, { width: `${share * 100}%` }]} />
      </View>
    </View>
  )
}

const rowStyles = StyleSheet.create({
  centred: { justifyContent: 'center' },
  atEnd: { justifyContent: 'flex-end' },
  // The words of a stacked field keep their own height rather than share the row's.
  words: { flexDirection: 'row' },
  half: { flex: 1 },
  typed: { gap: SIZES.space2 },
})

const useBarStyles = themedStyles((colours) =>
  StyleSheet.create({
    usage: { gap: SIZES.space2, justifyContent: 'center' },
    bar: {
      height: SIZES.space1,
      borderRadius: SIZES.radiusPill,
      overflow: 'hidden',
      backgroundColor: colours.track,
    },
    filled: { height: SIZES.space1, backgroundColor: colours.text },
  }),
)
