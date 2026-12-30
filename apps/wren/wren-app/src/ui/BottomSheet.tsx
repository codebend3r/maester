import { type ReactNode, useEffect, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native'
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  type SharedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'

import { KIT_COPY, WREN_ICONS } from '@raven/wren'
import { type Cover } from '@raven/wren-native'
import { sidesClearOf } from '@/shell/pageInsets'
import { type WrenTheme, themedStyles, useWrenTheme } from '@/theme/wrenTheme'
import { MOTION, RADIUS, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { AlbumArt } from '@/ui/AlbumArt'
import { ICON_BUTTON_VARIANTS, IconButton } from '@/ui/IconButton'
import { ScreenModal } from '@/ui/ScreenModal'

// The room at each side of a sheet, inside which its body lies, clear of a notch beside it.
const useSheetSides = () => sidesClearOf({ safe: useSafeAreaInsets(), least: SPACE.s2 })

// How wide a sheet's body is, for one that fits a grid to it.
export const useSheetWidth = (): number => {
  const { paddingLeft, paddingRight } = useSheetSides()
  return useWindowDimensions().width - paddingLeft - paddingRight
}

// A drag past this far down, or a flick this fast, lets the sheet go.
const DISMISS = { distance: 120, velocity: 900 } as const

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  root: { flex: 1 },
  room: { flex: 1, justifyContent: 'flex-end' },
  scrim: {
    backgroundColor: colors.scrim,
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: RADIUS.sheet,
    borderTopRightRadius: RADIUS.sheet,
    // Gives way to a keyboard on a screen too short for both.
    flexShrink: 1,
  },
  grabberZone: { alignItems: 'center', paddingVertical: SPACE.s2 },
  grabber: {
    backgroundColor: colors.line2,
    borderRadius: RADIUS.pill,
    height: SIZE.grabberHeight,
    width: SIZE.grabberWidth,
  },
  header: {
    alignItems: 'center',
    borderBottomColor: colors.line,
    borderBottomWidth: SIZE.hairline,
    flexDirection: 'row',
    gap: SPACE.s3,
    paddingBottom: SPACE.s3,
    paddingHorizontal: SPACE.s3,
  },
  // Gives way to the header and the home indicator once the sheet is as tall as it may be.
  body: { flexShrink: 1 },
  headerText: { flex: 1 },
  title: { ...TYPE.rowStrong, color: colors.text },
  subtitle: { ...TYPE.meta, color: colors.text2 },
}))

// What a sheet is about, at its top: a track's cover, its title and its line.
type SheetHead = { title: string; subtitle?: string; cover?: Cover | null }

type BottomSheetProps = {
  // Whether the sheet is up.
  isOpen: boolean
  // Asked once the sheet has gone, after a drag, a tap on the scrim, or Close.
  onClose: () => void
  head: SheetHead
  children: ReactNode
}

type SheetSlide = {
  // How far down the sheet is from its place, in points.
  offset: SharedValue<number>
  duration: number
  // Lets the sheet go, on the UI thread.
  slideAway: () => void
}

type SheetDragProps = SheetSlide & { isEnabled: boolean }

// A drag that takes the sheet down with the finger, then lets it go or springs it back.
const useSheetDrag = ({ offset, duration, slideAway, isEnabled }: SheetDragProps) =>
  usePanGesture({
    activeOffsetY: SPACE.s2,
    enabled: isEnabled,
    onUpdate: ({ translationY }) => {
      'worklet'
      offset.set(Math.max(0, translationY))
    },
    onDeactivate: ({ translationY, velocityY }) => {
      'worklet'
      if (translationY > DISMISS.distance || velocityY > DISMISS.velocity) {
        slideAway()
        return
      }
      offset.set(withSpring(0, { duration, dampingRatio: 1 }))
    },
  })

type SheetTopProps = { head: SheetHead; slide: SheetSlide }

// The grabber, over what the sheet is about and Close: the part that always drags it.
function SheetTop({ head, slide }: SheetTopProps) {
  const styles = useStyles()
  const { colors } = useWrenTheme()
  const drag = useSheetDrag({ ...slide, isEnabled: true })
  return (
    <GestureDetector gesture={drag}>
      <View>
        <View style={styles.grabberZone}>
          <View style={styles.grabber} />
        </View>
        <View style={styles.header}>
          {head.cover !== undefined && (
            <AlbumArt cover={head.cover} radius={RADIUS.thumb} size={SIZE.sheetArt} />
          )}
          <View style={styles.headerText}>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
              {head.title}
            </Text>
            {head.subtitle !== undefined && (
              <Text numberOfLines={1} style={styles.subtitle}>
                {head.subtitle}
              </Text>
            )}
          </View>
          <IconButton
            color={colors.text2}
            icon={WREN_ICONS.close}
            label={KIT_COPY.close}
            onPress={slide.slideAway}
            size={SIZE.smallButton}
            variant={ICON_BUTTON_VARIANTS.filled}
          />
        </View>
      </View>
    </GestureDetector>
  )
}

type SheetBodyProps = { slide: SheetSlide; children: ReactNode }

/**
 * What the sheet holds. Taller than its room, it scrolls and keeps the finger for that, and the
 * sheet goes by its top; otherwise it drags the sheet too.
 */
function SheetBody({ slide, children }: SheetBodyProps) {
  const styles = useStyles()
  const [room, setRoom] = useState(0)
  const [contentHeight, setContentHeight] = useState(0)
  // In whole points, so a rounded height never counts as taller.
  const isScrolling = Math.floor(contentHeight) > Math.ceil(room)
  const drag = useSheetDrag({ ...slide, isEnabled: !isScrolling })
  return (
    <GestureDetector gesture={drag}>
      <View style={styles.body}>
        <ScrollView
          bounces={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={(_width, content) => setContentHeight(content)}
          onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.height)}
          scrollEnabled={isScrolling}
        >
          {children}
        </ScrollView>
      </View>
    </GestureDetector>
  )
}

type OpenSheetProps = Omit<BottomSheetProps, 'isOpen'>

// The sheet while it is up, over its scrim: it slides in as it mounts.
function OpenSheet({ onClose, head, children }: OpenSheetProps) {
  const styles = useStyles()
  const { height } = useWindowDimensions()
  const safe = useSafeAreaInsets()
  const isReduced = useReducedMotion()
  const offset = useSharedValue(height)
  const duration = isReduced ? 0 : MOTION.sheet

  useEffect(() => {
    offset.set(withSpring(0, { duration, dampingRatio: 1 }))
  }, [offset, duration])

  // Slides the sheet off the bottom, then tells the screen it has gone.
  const slideAway = () => {
    'worklet'
    offset.set(
      withTiming(height, { duration }, (isDone) => {
        if (isDone) scheduleOnRN(onClose)
      }),
    )
  }

  const slide = { offset, duration, slideAway }

  // Clear of the home indicator and a notch beside it, however the device is held.
  const edges = { ...useSheetSides(), paddingBottom: safe.bottom + SPACE.s2 }

  const place = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }))
  const fade = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, offset.get() / height) }))

  return (
    <GestureHandlerRootView style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.select({ ios: 'padding' })}
        style={[styles.room, { paddingTop: safe.top + SPACE.s2 }]}
      >
        <Animated.View style={[styles.scrim, fade]}>
          <Pressable
            accessibilityLabel={KIT_COPY.close}
            accessibilityRole="button"
            onPress={slideAway}
            style={styles.root}
          />
        </Animated.View>
        <Animated.View accessibilityViewIsModal style={[styles.sheet, edges, place]}>
          <SheetTop head={head} slide={slide} />
          <SheetBody slide={slide}>{children}</SheetBody>
        </Animated.View>
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  )
}

/**
 * A sheet rising from the bottom over a scrim: a grabber, a head naming what it is about, and
 * its actions, which scroll where the screen is too short for them, as a phone's held sideways
 * is. It stands on the keyboard while one is up. It goes with a drag down, a tap on the scrim or
 * Close; it has no Cancel. It springs up in about a third of a second, or at once for a listener
 * who asked for less motion.
 */
export function BottomSheet({ isOpen, onClose, head, children }: BottomSheetProps) {
  return (
    <ScreenModal onRequestClose={onClose} visible={isOpen}>
      {isOpen && (
        <OpenSheet head={head} onClose={onClose}>
          {children}
        </OpenSheet>
      )}
    </ScreenModal>
  )
}
