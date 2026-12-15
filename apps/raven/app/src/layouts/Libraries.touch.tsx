import { Icon } from '@raven/native'
import type { ComponentType } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Chip } from '@/layouts/Chip.touch'
import { LibraryBackdrop, LibraryCardLines } from '@/layouts/libraryCardParts'
import type { LibrariesKit, LibrariesPageProps, LibraryCardProps } from '@/layouts/librariesKit'
import { isTabletClass } from '@/layouts/screenSizes'
import { useScreenClass } from '@/layouts/useScreenClass'
import { HomeScrollView } from '@/layouts/ScrollHome.touch'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { TouchNav } from '@/layouts/TouchNav'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { themedStyles, useTheme } from '@/theme/useTheme'

// The web's Libraries page under the thumb: its title and counts over the cards, stacked full width.
const LibrariesPage = ({ title, line, notice, onBack, children }: LibrariesPageProps) => {
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  return (
    <HomeScrollView
      contentContainerStyle={[
        styles.page,
        {
          paddingTop: insets.top + SIZES.space2,
          paddingBottom: insets.bottom + SIZES.space5,
          paddingLeft: insets.left + SIZES.space3,
          paddingRight: insets.right + SIZES.space3,
        },
      ]}
      style={styles.ground}
    >
      <TouchNav onBack={onBack} />
      <View style={styles.heading}>
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {line !== null && <Text style={styles.summary}>{line}</Text>}
      </View>
      {notice !== null && <Text style={styles.notice}>{notice}</Text>}
      <View style={styles.list}>{children}</View>
    </HomeScrollView>
  )
}

// How a card's head lays out: in one row on a tablet, stacked on a phone so the name takes the card's width.
const CARD_HEADS = { row: 'row', stacked: 'stacked' } as const
type CardHead = (typeof CARD_HEADS)[keyof typeof CARD_HEADS]

type CardHeadProps = Pick<
  LibraryCardProps,
  'name' | 'icon' | 'line' | 'isOpen' | 'toggle' | 'pin' | 'onOpen'
>

type CardControlsProps = Pick<LibraryCardProps, 'isOpen' | 'toggle' | 'pin'>

// Pin and the chevron, at the head's right.
const CardControls = ({ isOpen, toggle, pin }: CardControlsProps) => {
  const styles = useStyles()
  const { text } = useTheme((theme) => theme.palette)
  return (
    <>
      {pin !== null && (
        <Chip
          icon={APP_ICONS.pin}
          isDisabled={pin.isDisabled}
          isOn={pin.isPinned}
          label={pin.name}
          onPress={pin.onPress}
          text={pin.text}
        />
      )}
      {toggle !== null && (
        <Pressable
          accessibilityLabel={toggle.name}
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          onPress={toggle.onPress}
          style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
        >
          <View style={isOpen && styles.turned}>
            <Icon colour={text} name={APP_ICONS.expand} size={SIZES.text} />
          </View>
        </Pressable>
      )}
    </>
  )
}

type CardWellProps = Pick<LibraryCardProps, 'icon'>

const CardWell = ({ icon }: CardWellProps) => {
  const styles = useStyles()
  const { text } = useTheme((theme) => theme.palette)
  return (
    <View style={styles.well}>
      <Icon colour={text} name={icon} size={SIZES.textXl} />
    </View>
  )
}

// A tablet's head, the web's wide card: the well, the name over its counts, then Pin and the chevron, in one row.
const RowHead = ({ name, icon, line, isOpen, toggle, pin, onOpen }: CardHeadProps) => {
  const styles = useStyles()
  return (
    <View style={styles.head}>
      <Pressable
        accessibilityLabel={name}
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [styles.opener, pressed && styles.pressed]}
      >
        <CardWell icon={icon} />
        <View style={styles.words}>
          <Text variant={TEXT_VARIANTS.display} style={styles.name}>
            {name}
          </Text>
          <Text style={styles.line}>{line}</Text>
        </View>
      </Pressable>
      <CardControls isOpen={isOpen} pin={pin} toggle={toggle} />
    </View>
  )
}

/**
 * A phone's head, the web's narrow card: the well with Pin and the chevron at its right, then the
 * name and its counts under them across the card's whole width, a size down, so a long name wraps
 * by words instead of letters.
 */
const StackedHead = ({ name, icon, line, isOpen, toggle, pin, onOpen }: CardHeadProps) => {
  const styles = useStyles()
  return (
    <View style={styles.stacked}>
      <View style={styles.head}>
        <View style={styles.spread}>
          <CardWell icon={icon} />
        </View>
        <CardControls isOpen={isOpen} pin={pin} toggle={toggle} />
      </View>
      <Pressable
        accessibilityLabel={name}
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [styles.words, pressed && styles.pressed]}
      >
        <Text variant={TEXT_VARIANTS.display} style={[styles.name, styles.compactName]}>
          {name}
        </Text>
        <Text style={styles.line}>{line}</Text>
      </Pressable>
    </View>
  )
}

const CARD_HEAD_VIEWS = {
  [CARD_HEADS.row]: RowHead,
  [CARD_HEADS.stacked]: StackedHead,
} as const satisfies Record<CardHead, ComponentType<CardHeadProps>>

/**
 * A library's card, the web's: its icon in a well beside its name and counts, pressed to open
 * the library, Pin and the chevron at its right, and once opened how its work stands and its buttons,
 * each an icon with its words. Its newest video's picture fades in at its right. On a phone the
 * name drops under the well to take the card's whole width, as the web's narrow card does.
 */
const LibraryCard = ({
  name,
  icon,
  line,
  picture,
  isOpen,
  toggle,
  pin,
  onOpen,
  lines,
  actions,
}: LibraryCardProps) => {
  const styles = useStyles()
  const { raised } = useTheme((theme) => theme.palette)
  const isWide = isTabletClass(useScreenClass())
  const Head = CARD_HEAD_VIEWS[isWide ? CARD_HEADS.row : CARD_HEADS.stacked]
  return (
    <View style={styles.card}>
      {picture !== null && <LibraryBackdrop ground={raised} picture={picture} />}
      <View style={[styles.details, !isWide && styles.compactDetails]}>
        <Head
          icon={icon}
          isOpen={isOpen}
          line={line}
          name={name}
          onOpen={onOpen}
          pin={pin}
          toggle={toggle}
        />
        {isOpen && (
          <View style={styles.more}>
            <LibraryCardLines lines={lines} style={styles.line} />
            {actions.length > 0 && (
              <View style={styles.actions}>
                {actions.map((action) => (
                  <Chip
                    key={action.key}
                    icon={action.icon}
                    isDisabled={action.isDisabled}
                    label={action.name}
                    onPress={action.onPress}
                    text={action.text}
                  />
                ))}
              </View>
            )}
          </View>
        )}
      </View>
    </View>
  )
}

// Libraries on a phone or tablet: one page under the thumb, the cards stacked full width.
export const touchLibraries: LibrariesKit = { LibrariesPage, LibraryCard }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    page: { gap: SIZES.space4 },
    heading: { gap: SIZES.space1 },
    title: { color: colours.text, fontSize: SIZES.textXl },
    summary: { color: colours.muted, fontSize: SIZES.text },
    notice: { color: colours.muted, fontSize: SIZES.text },
    list: { gap: SIZES.space2 },
    card: {
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colours.line,
      borderRadius: SIZES.radiusLg,
      backgroundColor: colours.raised,
    },
    details: { gap: SIZES.space2, padding: SIZES.space4 },
    compactDetails: { padding: SIZES.space3 },
    stacked: { gap: SIZES.space2 },
    spread: { flex: 1, alignItems: 'flex-start' },
    head: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space3 },
    opener: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space3, flex: 1 },
    well: {
      width: SIZES.controlLarge,
      height: SIZES.controlLarge,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: SIZES.radiusLg,
      backgroundColor: colours.quiet,
    },
    words: { flexShrink: 1, gap: SIZES.space0 },
    name: { color: colours.text, fontSize: SIZES.textXl },
    compactName: { fontSize: SIZES.textLg },
    line: { color: colours.muted, fontSize: SIZES.textSm },
    toggle: {
      width: SIZES.fieldHeight,
      height: SIZES.fieldHeight,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: SIZES.radius,
    },
    turned: { transform: [{ rotate: '180deg' }] },
    more: { gap: SIZES.space2, paddingTop: SIZES.space2 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZES.space2 },
    pressed: { opacity: OPACITIES.pressed },
  }),
)
