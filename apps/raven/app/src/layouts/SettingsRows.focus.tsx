import { SETTING_ROWS } from '@raven/ui/headless'
import { REMOTE_KEYS, type RemoteKey, pressedKeyOf } from '@raven/native/headless'
import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { type ReactNode, useState } from 'react'
import {
  type AccessibilityState,
  Pressable,
  StyleSheet,
  TVFocusGuideView,
  View,
} from 'react-native'

import { ActionPanel, ChoicePanel } from '@/layouts/SettingsPanel.focus'
import { useOpeningFocus } from '@/layouts/focus'
import type {
  SettingsActionProps,
  SettingsChoiceProps,
  SettingsFactProps,
  SettingsFieldProps,
  SettingsItemProps,
  SettingsLinkProps,
  SettingsMenuAction,
  SettingsPin,
  SettingsPinsProps,
  SettingsSliderProps,
  SettingsToggleProps,
} from '@/layouts/settingsKit'
import { SETTINGS_TONES } from '@/layouts/settingsKit'
import { TV_ROW_ICON, useTvLook, useTvRowStyles } from '@/layouts/settingsLook.focus'
import { SettingsWords } from '@/layouts/settingsParts.focus'
import { settingsTonesFor } from '@/layouts/settingsStyles'
import {
  ADJUST_ACTIONS,
  type StepWay,
  adjustWayOf,
  chosenOptionOf,
  spokenRowOf,
  steppedValue,
} from '@/layouts/settingsValue'
import { MOVE_STEPS, SORTABLE_COPY, stepMoveOf } from '@/layouts/sortableKit'
import { Text } from '@/layouts/Text'
import { TvTextField } from '@/layouts/tvControls'
import { useRemote } from '@/layouts/useRemote'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

const SWITCH = { width: tvSize(84), height: tvSize(48), knob: tvSize(40) } as const
const KNOB_INSET = (SWITCH.height - SWITCH.knob) / 2

// What a fact does under the remote's select: nothing; it takes the remote so a long list scrolls.
const NOTHING_ON_PRESS = (): void => undefined

// How a screen reader takes a row: something pressed, turned on and off, read, or gone to.
const ROW_ROLES = { button: 'button', switch: 'switch', text: 'text', link: 'link' } as const

type RowRole = (typeof ROW_ROLES)[keyof typeof ROW_ROLES]

type RowPlateProps = {
  spoken: string
  hint?: string | null
  role: RowRole
  state?: AccessibilityState
  isDisabled?: boolean
  onPress: () => void
  children: ReactNode
}

// One row the remote lands on whole: pressed anywhere, it does its one thing.
const RowPlate = ({
  spoken,
  hint,
  role,
  state,
  isDisabled = false,
  onPress,
  children,
}: RowPlateProps) => {
  const { settle } = useOpeningFocus()
  const { styles } = useTvLook()
  const rowStyles = useTvRowStyles()
  return (
    <View style={styles.edge}>
      <Pressable
        accessibilityHint={hint ?? undefined}
        accessibilityLabel={spoken}
        accessibilityRole={role}
        accessibilityState={state}
        disabled={isDisabled}
        focusable={!isDisabled}
        onFocus={settle}
        onPress={onPress}
        style={({ focused }) => [
          styles.row,
          rowStyles.row,
          focused && rowStyles.focused,
          isDisabled && styles.off,
        ]}
      >
        {children}
      </Pressable>
    </View>
  )
}

type RowEndProps = { value: string; isCode?: boolean; icon?: IconName | null; dot?: string | null }

// What a row is set to, at its end, with a chevron where a press opens something.
const RowEnd = ({ value, isCode = false, icon = null, dot = null }: RowEndProps) => {
  const { styles } = useTvLook()
  const muted = useTheme((theme) => theme.palette.muted)
  return (
    <View style={styles.end}>
      {dot !== null && <View style={[styles.dot, { backgroundColor: dot }]} />}
      <Text style={[styles.value, isCode && styles.code]}>{value}</Text>
      {icon !== null && <Icon colour={muted} name={icon} size={TV_ROW_ICON} />}
    </View>
  )
}

// A setting the remote turns on and off, with a switch drawn at its end: tvOS has none of its own.
export const SettingsToggle = ({
  label,
  hint,
  isOn,
  isDisabled = false,
  onToggle,
}: SettingsToggleProps) => {
  const styles = useStyles()
  return (
    <RowPlate
      hint={hint}
      isDisabled={isDisabled}
      onPress={() => onToggle(!isOn)}
      role={ROW_ROLES.switch}
      spoken={label}
      state={{ checked: isOn, disabled: isDisabled }}
    >
      <SettingsWords hint={hint} label={label} />
      <View style={[styles.track, isOn && styles.trackOn]}>
        <View style={[styles.knob, isOn && styles.knobOn]} />
      </View>
    </RowPlate>
  )
}

// A setting with several answers: what is chosen now, and a panel of every one with what it means.
export const SettingsChoice = <K extends string>(props: SettingsChoiceProps<K>) => {
  const { label, hint, options, value, isDisabled = false } = props
  const [isOpen, setOpen] = useState(false)
  const chosen = chosenOptionOf({ options, value })
  const words = chosen?.label ?? ''
  return (
    <>
      <RowPlate
        hint={hint}
        isDisabled={isDisabled}
        onPress={() => setOpen(true)}
        role={ROW_ROLES.button}
        spoken={spokenRowOf({ label, value: words })}
        state={{ disabled: isDisabled }}
      >
        <SettingsWords hint={hint} label={label} />
        <RowEnd dot={chosen?.dot ?? null} icon={APP_ICONS.next} value={words} />
      </RowPlate>
      {isOpen && <ChoicePanel {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

// Which way a key moves a value: left down, right up.
const STEP_KEYS: Partial<Record<RemoteKey, StepWay>> = {
  [REMOTE_KEYS.left]: -1,
  [REMOTE_KEYS.right]: 1,
}

/**
 * A number the remote's left and right step while it is on the row. At the least, left is the
 * remote's own again and goes back to the list of sections.
 */
export const SettingsSlider = ({
  label,
  hint,
  range,
  step,
  value,
  format,
  onChange,
}: SettingsSliderProps) => {
  const { settle } = useOpeningFocus()
  const { styles } = useTvLook()
  const rowStyles = useTvRowStyles()
  const muted = useTheme((theme) => theme.palette.muted)
  const [isOn, setOn] = useState(false)
  const move = (way: StepWay) => {
    const next = steppedValue({ value, way, step, range })
    if (next !== value) onChange(next)
  }
  useRemote((event) => {
    const key = isOn ? pressedKeyOf(event) : null
    const way = key === null ? undefined : STEP_KEYS[key]
    if (way !== undefined) move(way)
  })
  return (
    <TVFocusGuideView
      style={styles.edge}
      trapFocusLeft={isOn && value > range.min}
      trapFocusRight={isOn}
    >
      <Pressable
        accessibilityActions={ADJUST_ACTIONS}
        accessibilityHint={hint ?? undefined}
        accessibilityLabel={label}
        accessibilityRole="adjustable"
        accessibilityValue={{ min: range.min, max: range.max, now: value, text: format(value) }}
        onAccessibilityAction={({ nativeEvent }) => {
          const way = adjustWayOf(nativeEvent.actionName)
          if (way !== null) move(way)
        }}
        onBlur={() => setOn(false)}
        onFocus={() => {
          setOn(true)
          settle()
        }}
        style={({ focused }) => [styles.row, rowStyles.row, focused && rowStyles.focused]}
      >
        <SettingsWords hint={hint} label={label} />
        <View style={styles.end}>
          <Icon colour={muted} name={APP_ICONS.back} size={TV_ROW_ICON} />
          <Text style={styles.value}>{format(value)}</Text>
          <Icon colour={muted} name={APP_ICONS.next} size={TV_ROW_ICON} />
        </View>
      </Pressable>
    </TVFocusGuideView>
  )
}

// A fact read, not set. The remote still lands on it, so a list of them longer than the screen scrolls.
export const SettingsFact = ({ label, hint, value, isCode }: SettingsFactProps) => (
  <RowPlate
    hint={hint}
    onPress={NOTHING_ON_PRESS}
    role={ROW_ROLES.text}
    spoken={spokenRowOf({ label, value })}
  >
    <SettingsWords hint={hint} label={label} />
    <RowEnd isCode={isCode} value={value} />
  </RowPlate>
)

// A row that opens a page, with what it stands at and a chevron at its end.
export const SettingsLink = ({ label, hint, value, onPress }: SettingsLinkProps) => (
  <RowPlate
    hint={hint}
    onPress={onPress}
    role={ROW_ROLES.link}
    spoken={spokenRowOf({ label, value })}
  >
    <SettingsWords hint={hint} label={label} />
    <RowEnd icon={APP_ICONS.next} value={value} />
  </RowPlate>
)

// A row that does one thing, the whole of it pressed, with its button drawn at the end.
export const SettingsAction = ({ label, hint, button }: SettingsActionProps) => {
  const { styles } = useTvLook()
  const tones = useTones()
  const { text, name = label ?? text, tone = SETTINGS_TONES.plain, isDisabled, onPress } = button
  return (
    <RowPlate
      hint={hint}
      isDisabled={isDisabled}
      onPress={onPress}
      role={ROW_ROLES.button}
      spoken={name}
      state={{ disabled: !!isDisabled }}
    >
      <SettingsWords hint={hint} label={label ?? text} />
      {label !== null && (
        <View style={[styles.button, tones[tone].button]}>
          <Text style={[styles.buttonText, tones[tone].text]}>{text}</Text>
        </View>
      )}
    </RowPlate>
  )
}

// A row's first action as one of the panel's.
const FIRST_ACTION = 'first'

/**
 * One of a list. Pressed, it opens everything that can be done to it beside the page, or does the
 * only thing there is; with nothing to do it is a fact.
 */
export const SettingsItem = ({
  label,
  hint,
  mark = null,
  tag = null,
  value = null,
  button = null,
  menu = null,
  tvValue = '',
}: SettingsItemProps) => {
  const [isOpen, setOpen] = useState(false)
  const first: readonly SettingsMenuAction[] =
    button === null || !!button.isDisabled
      ? []
      : [{ key: FIRST_ACTION, label: button.text, isDestructive: false, onPress: button.onPress }]
  const actions = [...first, ...(menu?.actions ?? []).filter((action) => !action.isDisabled)]
  const words = tag ?? value ?? button?.text ?? tvValue
  const canPress = actions.length > 0
  const press = () => {
    const [only, ...others] = actions
    if (only !== undefined && others.length === 0) return only.onPress()
    if (canPress) setOpen(true)
  }
  return (
    <>
      <RowPlate
        hint={hint}
        onPress={press}
        role={canPress ? ROW_ROLES.button : ROW_ROLES.text}
        spoken={spokenRowOf({ label, value: words })}
      >
        <SettingsWords hint={hint} label={label} mark={mark} />
        <RowEnd icon={canPress ? APP_ICONS.next : null} value={words} />
      </RowPlate>
      {isOpen && <ActionPanel actions={actions} onClose={() => setOpen(false)} title={label} />}
    </>
  )
}

const NOTHING_ON_SUBMIT = (): void => undefined

/**
 * A setting that is typed: the remote selects the field, which opens the platform's own keyboard,
 * and its done sends what was typed, as the button under it does.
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
}: SettingsFieldProps) => {
  const { settle } = useOpeningFocus()
  const { styles } = useTvLook()
  const fieldStyles = useStyles()
  return (
    <>
      <View style={[styles.edge, styles.row]}>
        <SettingsWords hint={hint} label={label} />
        <View style={fieldStyles.field}>
          <TvTextField
            isPreferred={false}
            label={label}
            onChangeText={onChangeText}
            onFocused={settle}
            onSubmit={onSubmit}
            placeholder={placeholder}
            secureTextEntry={isSecret}
            value={value}
          />
        </View>
      </View>
      {button !== null && (
        <SettingsAction button={{ ...button, onPress: () => onSubmit(value) }} label={null} />
      )}
    </>
  )
}

type PinRowProps = {
  pin: SettingsPin
  index: number
  keys: readonly string[]
} & Pick<SettingsPinsProps, 'onMove' | 'onUnpin'>

// The moves a pin's panel offers, each the way it goes.
const PIN_MOVES = [
  { step: MOVE_STEPS.up, label: SORTABLE_COPY.moveUp },
  { step: MOVE_STEPS.down, label: SORTABLE_COPY.moveDown },
] as const

// A pinned library: pressed, it opens Move up, Move down and Unpin.
const PinRow = ({ pin, index, keys, onMove, onUnpin }: PinRowProps) => {
  const moves = PIN_MOVES.flatMap(({ step, label }) => {
    const move = stepMoveOf({ keys, index, step, pinnedCount: 0, movableCount: keys.length })
    return move === null
      ? []
      : [{ key: label, label, isDestructive: false, onPress: () => onMove(move) }]
  })
  return (
    <SettingsItem
      hint={pin.serverName}
      label={pin.name}
      menu={{
        name: pin.name,
        actions: [
          ...moves,
          {
            key: pin.key,
            label: SETTING_ROWS.pins.unpin,
            isDestructive: false,
            onPress: () => onUnpin(pin.key),
          },
        ],
      }}
      tvValue={SETTING_ROWS.pins.move}
    />
  )
}

// The pinned libraries in their order, each moved a place at a time from its panel.
export const SettingsPins = ({ pins, ...change }: SettingsPinsProps) =>
  pins.map((pin, index) => (
    <PinRow key={pin.key} {...change} index={index} keys={pins.map(({ key }) => key)} pin={pin} />
  ))

const useTones = themedStyles(settingsTonesFor)

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    track: {
      width: SWITCH.width,
      height: SWITCH.height,
      padding: KNOB_INSET,
      borderRadius: TV_SIZES.radiusPill,
      backgroundColor: colours.line,
    },
    trackOn: { alignItems: 'flex-end', backgroundColor: colours.accent },
    knob: {
      width: SWITCH.knob,
      height: SWITCH.knob,
      borderRadius: TV_SIZES.radiusPill,
      backgroundColor: colours.muted,
    },
    knobOn: { backgroundColor: colours.onAccent },
    field: { width: tvSize(560) },
  }),
)
