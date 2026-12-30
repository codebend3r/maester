import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { type ComponentRef, type ReactNode, useRef, useState } from 'react'
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'

import { Text } from '@/layouts/Text'
import type { PlateView } from '@/layouts/tvControls'
import { APP_ICONS } from '@/theme/icons'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

// Where a pill stands on the screen, for its panel to open under it.
type Anchor = { x: number; y: number; width: number; height: number }

// Under the top row's pills, for a panel opened before its pill could be measured.
const TOP_ROW: Anchor = { x: TV_GUTTER, y: tvSize(44), width: 0, height: tvSize(60) }

type ToolPanelHold = {
  view: PlateView
  anchor: Anchor
  isOpen: boolean
  open: () => void
  close: () => void
}

// Whether a pill's panel is open, and where the pill stood as it was pressed.
export const useToolPanel = (): ToolPanelHold => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const [anchor, setAnchor] = useState<Anchor>(TOP_ROW)
  const [isOpen, setIsOpen] = useState(false)
  return {
    view,
    anchor,
    isOpen,
    open: () => {
      view.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height }))
      setIsOpen(true)
    },
    close: () => setIsOpen(false),
  }
}

type ToolPanelProps = {
  // What the panel is of: "Sort".
  title: string
  anchor: Anchor
  width: number
  height?: number
  // The pill it opened from, drawn again over the dim so it is clear what the panel belongs to.
  pill: ReactNode
  onClose: () => void
  children: ReactNode
}

/**
 * The panel a TV's pill opens under itself, the page dimmed behind it. It stays open as a choice
 * is made, so the page is seen to follow, and Menu or Back closes it.
 */
export const ToolPanel = ({
  title,
  anchor,
  width,
  height,
  pill,
  onClose,
  children,
}: ToolPanelProps) => {
  const styles = usePanelStyles()
  const screen = useWindowDimensions()
  const top = anchor.y + anchor.height + TV_SIZES.space3
  // The pills stand at the row's right, so one whose words change with a choice keeps its right edge.
  const pillRight = screen.width - anchor.x - anchor.width
  return (
    <Modal transparent visible onRequestClose={onClose}>
      <View style={styles.shade} />
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.pill, { right: pillRight, top: anchor.y }]}
      >
        {pill}
      </View>
      <View
        accessibilityLabel={title}
        style={[
          styles.panel,
          {
            top,
            left: Math.min(anchor.x, screen.width - TV_GUTTER - width),
            width,
            height,
            maxHeight: screen.height - top - TV_SIZES.space6,
          },
        ]}
      >
        {children}
      </View>
    </Modal>
  )
}

type PanelOptionProps = {
  label: string
  // Said and drawn at the line's end: a count, how a sort runs, what a group is set to.
  detail?: string | null
  // Drawn before `detail`: a sort's arrow.
  detailIcon?: IconName | null
  isOn: boolean
  // Drawn faint: a filter no title answers to.
  isFaint?: boolean
  isPreferred?: boolean
  // Keeps a tick's room before the label, for a list some of whose lines are ticked.
  hasTick?: boolean
  onFocused?: () => void
  onPress: () => void
}

// A line of a panel, light while the remote is on it, as a pill is.
export const PanelOption = ({
  label,
  detail = null,
  detailIcon = null,
  isOn,
  isFaint = false,
  isPreferred = false,
  hasTick = true,
  onFocused,
  onPress,
}: PanelOptionProps) => {
  const styles = usePanelStyles()
  const { ground, text, muted } = useTheme((theme) => theme.palette)
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected: isOn }}
      accessibilityValue={detail === null ? undefined : { text: detail }}
      hasTVPreferredFocus={isPreferred}
      onFocus={onFocused}
      onPress={onPress}
      style={({ focused }) => [
        styles.option,
        focused && styles.focused,
        isFaint && !focused && styles.faint,
      ]}
    >
      {({ focused }) => (
        <>
          {hasTick && (
            <View style={styles.tick}>
              {isOn && <Icon colour={focused ? ground : text} name={APP_ICONS.check} size={TICK} />}
            </View>
          )}
          <Text
            numberOfLines={1}
            style={[styles.label, { color: focused ? ground : text }, isOn && styles.chosen]}
          >
            {label}
          </Text>
          {detailIcon !== null && (
            <Icon colour={focused ? ground : muted} name={detailIcon} size={TICK} />
          )}
          {detail !== null && (
            <Text numberOfLines={1} style={[styles.detail, { color: focused ? ground : muted }]}>
              {detail}
            </Text>
          )}
        </>
      )}
    </Pressable>
  )
}

const TICK = tvSize(24)

export const usePanelStyles = themedStyles((colours) =>
  StyleSheet.create({
    shade: { ...StyleSheet.absoluteFill, backgroundColor: colours.deep, opacity: 0.55 },
    pill: { position: 'absolute' },
    panel: {
      position: 'absolute',
      gap: TV_SIZES.space3,
      padding: TV_SIZES.space4,
      borderRadius: TV_SIZES.radiusLg,
      borderWidth: tvSize(1),
      borderColor: colours.line,
      backgroundColor: colours.raised,
    },
    options: { gap: TV_SIZES.space0 },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space2,
      minHeight: tvSize(56),
      paddingVertical: TV_SIZES.space1,
      paddingHorizontal: TV_SIZES.space3,
      borderRadius: TV_SIZES.radius,
    },
    focused: { backgroundColor: colours.text },
    faint: { opacity: 0.4 },
    tick: { width: TICK },
    label: { flex: 1, fontSize: tvSize(26) },
    chosen: { fontWeight: 'bold' },
    detail: { flexShrink: 1, fontSize: tvSize(22) },
    hint: { color: colours.muted, fontSize: tvSize(20) },
  }),
)
