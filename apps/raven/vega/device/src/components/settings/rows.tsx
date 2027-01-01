import type { SettingChoices } from '@raven/ui/settings'
import { useRef, useState } from 'react'
import { StyleSheet, Text, TVFocusGuideView, type View as ViewType, View } from 'react-native'

import { SettingRow, type SettingWords } from '@/components/settings/SettingRow'
import { VEGA_COPY } from '@/copy'
import type { Nudge } from '@/item/ratingSheet'
import { useHeldNudge } from '@/item/useHeldNudge'
import { useBackPress } from '@/navigation/useBackPress'
import { type SettingsSheet, useSettingsSheet } from '@/settings/sheet'
import { COLOURS, RADII, SETTINGS, SPACE } from '@/theme/tokens'

const { marks: MARKS, settings: COPY } = VEGA_COPY

type FactRowProps = SettingWords & { value: string }

// Something to read: its name, and how it stands at the right.
export const FactRow = ({ label, hint, value }: FactRowProps) => (
  <SettingRow hint={hint} label={label} accessibilityRole="text" said={COPY.said({ label, value })}>
    <Text style={styles.value}>{value}</Text>
  </SettingRow>
)

type LineRowProps = { text: string }

// A card's one line in place of its rows: still reading, nothing there, or why a change was not saved.
export const LineRow = ({ text }: LineRowProps) => (
  <SettingRow label={text} accessibilityRole="text" said={text} />
)

type FailureRowProps = { text: string | null }

// Why the last change was not saved, said under what it changed; nothing while none failed.
export const FailureRow = ({ text }: FailureRowProps) => text !== null && <LineRow text={text} />

type SwitchRowProps = SettingWords & {
  isOn: boolean
  onToggle: (isOn: boolean) => void
  isDisabled?: boolean
}

export const SwitchRow = ({ label, hint, isOn, onToggle, isDisabled }: SwitchRowProps) => (
  <SettingRow
    hint={hint}
    isDisabled={isDisabled}
    isOn={isOn}
    label={label}
    onPress={() => onToggle(!isOn)}
    accessibilityRole="switch"
    said={COPY.said({ label, value: isOn ? MARKS.on : MARKS.off })}
  >
    <View style={[styles.switch, isOn && styles.switchOn]}>
      <View style={[styles.knob, isOn && styles.knobOn]} />
    </View>
  </SettingRow>
)

type ActionRowProps = SettingWords & {
  // The words on its button, which say what Select does.
  button: string
  onPress: () => void
  isDisabled?: boolean
}

// Something to do, its button at the right; the whole row is what the remote presses.
export const ActionRow = ({ label, hint, button, onPress, isDisabled }: ActionRowProps) => (
  <SettingRow
    hint={hint}
    isDisabled={isDisabled}
    label={label}
    onPress={onPress}
    accessibilityRole="button"
    said={label}
  >
    <ButtonFace label={button} />
  </SettingRow>
)

type ButtonFaceProps = { label: string }

const ButtonFace = ({ label }: ButtonFaceProps) => (
  <View style={styles.button}>
    <Text style={styles.buttonLabel}>{label}</Text>
  </View>
)

// The row a sheet is opened from, which has the remote again as the sheet closes.
const useSheetRow = () => {
  const rowRef = useRef<ViewType>(null)
  const open = useSettingsSheet((state) => state.open)
  const openSheet = (sheet: SettingsSheet) =>
    open({ sheet, onClosed: () => rowRef.current?.requestTVFocus() })
  return { rowRef, openSheet }
}

type AskRowProps = SettingWords & {
  button: string
  // The question it asks before anything is done.
  sheet: SettingsSheet
  isDisabled?: boolean
}

// Something to do that asks first.
export const AskRow = ({ label, hint, button, sheet, isDisabled }: AskRowProps) => {
  const { rowRef, openSheet } = useSheetRow()
  return (
    <SettingRow
      hint={hint}
      isDisabled={isDisabled}
      label={label}
      onPress={() => openSheet(sheet)}
      accessibilityRole="button"
      rowRef={rowRef}
      said={label}
    >
      <ButtonFace label={button} />
    </SettingRow>
  )
}

type LinkRowProps = SettingWords & { value: string; onPress: () => void }

// A row that leads somewhere: to a title's page.
export const LinkRow = ({ label, hint, value, onPress }: LinkRowProps) => (
  <SettingRow
    hint={hint}
    label={label}
    onPress={onPress}
    accessibilityRole="button"
    said={COPY.said({ label, value })}
  >
    <LeadingValue value={value} />
  </SettingRow>
)

type LeadingValueProps = { value: string }

// Where a row stands, and the mark that Select opens more.
const LeadingValue = ({ value }: LeadingValueProps) => (
  <>
    <Text style={styles.value}>{value}</Text>
    <Text style={styles.chevron}>{COPY.chevron}</Text>
  </>
)

type SheetRowProps = SettingWords & { value: string; sheet: SettingsSheet; isDisabled?: boolean }

// A row whose Select opens the drawer at the right.
export const SheetRow = ({ label, hint, value, sheet, isDisabled }: SheetRowProps) => {
  const { rowRef, openSheet } = useSheetRow()
  return (
    <SettingRow
      hint={hint}
      isDisabled={isDisabled}
      label={label}
      onPress={() => openSheet(sheet)}
      accessibilityRole="button"
      rowRef={rowRef}
      said={COPY.said({ label, value })}
    >
      <LeadingValue value={value} />
    </SettingRow>
  )
}

type ChoiceRowProps<V extends string | number> = SettingWords & {
  // The values to choose from, in the order the drawer lists them.
  values: readonly V[]
  // Each one's name, and the sentence the drawer says under it.
  choices: SettingChoices<V>
  value: V
  onChoose: (value: V) => void
  isDisabled?: boolean
}

// One choice out of a few: the one in use at the right, and all of them in the drawer.
export const ChoiceRow = <V extends string | number>({
  label,
  hint,
  values,
  choices,
  value,
  onChoose,
  isDisabled,
}: ChoiceRowProps<V>) => (
  <SheetRow
    hint={hint}
    isDisabled={isDisabled}
    label={label}
    sheet={{
      title: label,
      note: null,
      options: values.map((each) => ({
        key: String(each),
        label: choices[each].label,
        hint: choices[each].hint,
        isChosen: each === value,
        onChoose: () => onChoose(each),
      })),
    }}
    value={choices[value].label}
  />
)

type StepRowProps = SettingWords & {
  value: string
  // One step lower or higher. A held key calls it again and again, so it reads the setting as it then is.
  onStep: (by: Nudge) => void
}

/**
 * A number Left and Right change, once Select has taken hold of it: until then they move the
 * remote as on every row, so passing over it on the way to the list changes nothing. Select or
 * Back lets go of it, and so does leaving the row.
 */
export const StepRow = ({ label, hint, value, onStep }: StepRowProps) => {
  const [isChanging, setIsChanging] = useState(false)
  const stopHold = useHeldNudge({ isListening: isChanging, onNudge: onStep })
  const letGo = () => {
    stopHold()
    setIsChanging(false)
  }
  useBackPress({ isActive: isChanging, onBack: letGo })
  return (
    <TVFocusGuideView trapFocusLeft={isChanging} trapFocusRight={isChanging}>
      <SettingRow
        hint={isChanging ? COPY.adjustHint : hint}
        label={label}
        onBlur={letGo}
        onPress={() => (isChanging ? letGo() : setIsChanging(true))}
        accessibilityRole="adjustable"
        said={label}
        saidValue={value}
      >
        <Text style={[styles.chevron, isChanging && styles.chevronLit]}>{COPY.less}</Text>
        <Text style={styles.value}>{value}</Text>
        <Text style={[styles.chevron, isChanging && styles.chevronLit]}>{COPY.chevron}</Text>
      </SettingRow>
    </TVFocusGuideView>
  )
}

// What the knob leaves over and under it inside the switch.
const KNOB_INSET = (SETTINGS.switch.height - SETTINGS.switch.knob) / 2

const styles = StyleSheet.create({
  value: { flexShrink: 1, color: COLOURS.birch, fontSize: SETTINGS.row.value, textAlign: 'right' },
  chevron: { color: COLOURS.lichen, fontSize: SETTINGS.row.value },
  chevronLit: { color: COLOURS.bark, fontWeight: 'bold' },
  switch: {
    width: SETTINGS.switch.width,
    height: SETTINGS.switch.height,
    padding: KNOB_INSET,
    alignItems: 'flex-start',
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.mossLine,
  },
  switchOn: { alignItems: 'flex-end', backgroundColor: COLOURS.leaf },
  knob: {
    width: SETTINGS.switch.knob,
    height: SETTINGS.switch.knob,
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.birch,
  },
  knobOn: { backgroundColor: COLOURS.onLeaf },
  button: {
    height: SETTINGS.button.height,
    justifyContent: 'center',
    paddingHorizontal: SPACE.large,
    borderRadius: RADII.card,
    backgroundColor: COLOURS.moss,
  },
  buttonLabel: { color: COLOURS.bark, fontSize: SETTINGS.button.label, fontWeight: '600' },
})
