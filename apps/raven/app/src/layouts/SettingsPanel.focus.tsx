import { Icon } from '@raven/native'
import { type ReactNode, useRef } from 'react'
import { type ComponentRef } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { useFocusOnMount } from '@/layouts/focus'
import type { SettingsChoiceProps, SettingsMenuAction } from '@/layouts/settingsKit'
import { TV_ROW_ICON, useTvLook, useTvRowStyles } from '@/layouts/settingsLook.focus'
import { SettingsCard } from '@/layouts/settingsParts'
import { SettingsWords } from '@/layouts/settingsParts.focus'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

const PANEL_WIDTH = tvSize(820)

type SidePanelProps = { title: string; onClose: () => void; children: ReactNode }

// A panel down the screen's right over the dimmed page, which Menu or Back closes.
const SidePanel = ({ title, onClose, children }: SidePanelProps) => {
  const { styles: look } = useTvLook()
  const styles = useStyles()
  return (
    <Modal transparent visible onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.shade} />
        <View accessibilityLabel={title} accessibilityViewIsModal style={styles.panel}>
          <Text
            accessibilityRole="header"
            numberOfLines={2}
            style={styles.title}
            variant={TEXT_VARIANTS.display}
          >
            {title}
          </Text>
          <ScrollView contentContainerStyle={styles.options}>
            <SettingsCard styles={look}>{children}</SettingsCard>
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}

type PanelRowProps = {
  label: string
  hint?: string | null
  dot?: string
  isChosen?: boolean
  // Whether the panel opens on it.
  isOpening: boolean
  onPress: () => void
}

const PanelRow = ({
  label,
  hint = null,
  dot,
  isChosen = false,
  isOpening,
  onPress,
}: PanelRowProps) => {
  const { styles } = useTvLook()
  const rowStyles = useTvRowStyles()
  const text = useTheme((theme) => theme.palette.text)
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  useFocusOnMount({ view, isAsked: isOpening })
  return (
    <View style={styles.edge}>
      <Pressable
        ref={view}
        accessibilityHint={hint ?? undefined}
        accessibilityLabel={label}
        accessibilityRole="button"
        accessibilityState={{ selected: isChosen }}
        hasTVPreferredFocus={isOpening}
        onPress={onPress}
        style={({ focused }) => [styles.row, rowStyles.row, focused && rowStyles.focused]}
      >
        {dot !== undefined && <View style={[styles.dot, { backgroundColor: dot }]} />}
        <SettingsWords hint={hint} label={label} />
        {isChosen && <Icon colour={text} name={APP_ICONS.check} size={TV_ROW_ICON} />}
      </Pressable>
    </View>
  )
}

type ChoicePanelProps<K extends string> = Pick<
  SettingsChoiceProps<K>,
  'label' | 'options' | 'value' | 'onChoose'
> & { onClose: () => void }

/**
 * What a setting can be, on a TV: each choice with what it means under it, the remote on the one
 * set now, which a check marks. Choosing closes the panel.
 */
export const ChoicePanel = <K extends string>({
  label,
  options,
  value,
  onChoose,
  onClose,
}: ChoicePanelProps<K>) => {
  const isKnown = options.some((option) => option.key === value)
  return (
    <SidePanel onClose={onClose} title={label}>
      {options.map((option, index) => (
        <PanelRow
          key={option.key}
          dot={option.dot}
          hint={option.hint}
          isChosen={option.key === value}
          isOpening={isKnown ? option.key === value : index === 0}
          label={option.label}
          onPress={() => {
            onClose()
            onChoose(option.key)
          }}
        />
      ))}
    </SidePanel>
  )
}

type ActionPanelProps = {
  title: string
  actions: readonly SettingsMenuAction[]
  onClose: () => void
}

// What can be done to one of a list, opened by pressing its row; what cannot be done just now is left out.
export const ActionPanel = ({ title, actions, onClose }: ActionPanelProps) => (
  <SidePanel onClose={onClose} title={title}>
    {actions
      .filter(({ isDisabled = false }) => !isDisabled)
      .map(({ key, label, onPress }, index) => (
        <PanelRow
          key={key}
          isOpening={index === 0}
          label={label}
          onPress={() => {
            onClose()
            onPress()
          }}
        />
      ))}
  </SidePanel>
)

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    backdrop: { flex: 1, alignItems: 'flex-end' },
    shade: { ...StyleSheet.absoluteFill, backgroundColor: colours.deep, opacity: 0.7 },
    panel: {
      flex: 1,
      width: PANEL_WIDTH,
      gap: TV_SIZES.space4,
      paddingVertical: tvSize(64),
      paddingHorizontal: tvSize(56),
      backgroundColor: colours.ground,
    },
    title: {
      color: colours.text,
      fontSize: tvSize(40),
      lineHeight: tvSize(40) * LINE_RATIO,
    },
    options: { flexGrow: 1, justifyContent: 'center' },
  }),
)
