import { USER_RATING_RANGE, steppedUserRating } from '@raven/core'
import { Icon } from '@raven/native'
import { BUTTON_TONES, REMOTE_KEYS, type RemoteKey, pressedKeyOf } from '@raven/native/headless'
import type { IconName } from '@raven/ui/iconDrawings'
import { type ComponentRef, useEffect, useRef, useState } from 'react'
import {
  Modal,
  Pressable,
  StyleSheet,
  TVFocusGuideView,
  type TVRemoteEvent,
  View,
  useTVEventHandler,
} from 'react-native'

import { ITEM_RATING_COPY, RATING_SHEET_COPY } from '@/layouts/copy'
import { useFocusOnMount } from '@/layouts/focus'
import { useToneStyles } from '@/layouts/formStyles'
import type { ItemRating } from '@/layouts/itemKit'
import { ratingHoldStepOf } from '@/layouts/ratingPicker'
import { heldSeekOf } from '@/layouts/remoteKeys'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { useSheetStyles } from '@/layouts/TvSheet.focus'
import { LINE_RATIO } from '@/layouts/textHeights'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

// How large the sheet's figure stands, and the round minus and plus either side of it.
const FIGURE_SIZE = tvSize(128)
const STEP_SIZE = tvSize(88)

// How thick the minus's line and the bar under the figure stand.
const BAR_HEIGHT = tvSize(8)

// How often a held left or right moves the rating.
const HOLD_TICK_MS = 80

// Which way the rating moves: down or up.
type StepWay = -1 | 1

type StepProps = { direction: StepWay; by: number }

// Which way a key moves the rating: left down, right up.
const STEP_KEYS: Partial<Record<RemoteKey, StepWay>> = {
  [REMOTE_KEYS.left]: -1,
  [REMOTE_KEYS.right]: 1,
}

// The screen reader's own ways to move the rating, as React Native names an adjustable's.
const ADJUST_ACTIONS = { increment: 'increment', decrement: 'decrement' } as const

const ADJUST_STEPS: Record<string, StepWay | undefined> = {
  [ADJUST_ACTIONS.increment]: 1,
  [ADJUST_ACTIONS.decrement]: -1,
}

// What hears each of the remote's presses.
type RemoteResponder = (event: TVRemoteEvent) => void

/**
 * Hears the remote through the fork's `useTVEventHandler`, which subscribes again whenever its
 * listener changes; one listener for the sheet's life reads the latest answer instead.
 */
const useRemote = (respond: RemoteResponder) => {
  const latest = useRef(respond)
  useEffect(() => {
    latest.current = respond
  })
  const [listener] = useState(() => (event: TVRemoteEvent) => latest.current(event))
  useTVEventHandler(listener)
}

type UseRatingStepsProps = {
  // Whether the remote is on the figure, so left and right are the rating's.
  isOn: boolean
  onStep: (by: number) => void
}

/**
 * Left and right as the rating's own while the remote is on its figure: a press moves it by one,
 * and a key held moves it every `HOLD_TICK_MS`, by one at first and then faster, until it comes
 * up. Returns the way the last press went, for the minus or the plus to light.
 */
const useRatingSteps = ({ isOn, onStep }: UseRatingStepsProps): StepWay | null => {
  const [way, setWay] = useState<StepWay | null>(null)
  const hold = useRef<ReturnType<typeof setInterval> | null>(null)
  const ticks = useRef(0)
  const [stop] = useState(() => () => {
    if (hold.current !== null) clearInterval(hold.current)
    hold.current = null
  })
  const step = ({ direction, by }: StepProps) => {
    setWay(direction)
    onStep(direction * by)
  }
  useEffect(() => stop, [stop])
  useRemote((event) => {
    if (!isOn) return
    const held = heldSeekOf(event)
    if (held !== null) {
      stop()
      if (!held.isDown) return
      ticks.current = 0
      hold.current = setInterval(() => {
        ticks.current += 1
        step({ direction: held.direction, by: ratingHoldStepOf(ticks.current) })
      }, HOLD_TICK_MS)
      return
    }
    const key = pressedKeyOf(event)
    const direction = key === null ? undefined : STEP_KEYS[key]
    if (direction !== undefined) step({ direction, by: 1 })
  })
  return isOn ? way : null
}

type SheetButtonProps = {
  icon: IconName
  text: string
  tone: typeof BUTTON_TONES.primary | typeof BUTTON_TONES.quiet
  onPress: () => void
}

// One of the sheet's two buttons: its icon and its words, ringed while the remote is on it.
const SheetButton = ({ icon, text, tone, onPress }: SheetButtonProps) => {
  const styles = useStyles()
  const toneStyles = useToneStyles()
  const palette = useTheme((theme) => theme.palette)
  const colour = tone === BUTTON_TONES.primary ? palette.onAccent : palette.text
  return (
    <Pressable
      accessibilityLabel={text}
      accessibilityRole="button"
      onPress={onPress}
      style={({ focused }) => [styles.button, toneStyles[tone].button, focused && styles.focused]}
    >
      <Icon colour={colour} name={icon} size={TV_SIZES.textXl} />
      <Text style={[styles.buttonLabel, toneStyles[tone].label]}>{text}</Text>
    </Pressable>
  )
}

type RatingSheetProps = {
  rating: ItemRating
  // Menu or Back, and either button once it has done its work.
  onClose: () => void
}

/**
 * The sheet a TV rates a title in, in place of a list: Your rating, the figure out of 100
 * between a minus and a plus over a bar as full as the rating, then Save rating and, for a title
 * that has one, Remove rating. It opens with the remote on the figure, where left and right
 * change it by one, a hold moves it faster and select saves what it shows; Down reaches the
 * buttons, and Menu or Back closes it with nothing changed.
 */
export const RatingSheet = ({ rating, onClose }: RatingSheetProps) => {
  const sheet = useSheetStyles({ isOverPicture: false })
  const styles = useStyles()
  const palette = useTheme((theme) => theme.palette)
  const figure = useRef<ComponentRef<typeof Pressable>>(null)
  const [value, setValue] = useState(() => steppedUserRating({ rating: rating.value, by: 0 }))
  const [isOnFigure, setOnFigure] = useState(false)
  const moveBy = (by: number) => setValue((current) => steppedUserRating({ rating: current, by }))
  const way = useRatingSteps({ isOn: isOnFigure, onStep: moveBy })
  useFocusOnMount({ view: figure })
  const choose = (next: number | null) => {
    rating.onChoose(next)
    onClose()
  }
  return (
    <Modal transparent visible onRequestClose={onClose}>
      <View style={sheet.backdrop}>
        <View style={sheet.shade} />
        <View accessibilityLabel={ITEM_RATING_COPY.label} style={[sheet.panel, styles.panel]}>
          <Text accessibilityRole="header" style={styles.caption}>
            {ITEM_RATING_COPY.label}
          </Text>
          {/* Left and right are the figure's own, so the system must not move the focus with them. */}
          <TVFocusGuideView trapFocusLeft trapFocusRight>
            <Pressable
              ref={figure}
              accessibilityActions={[
                { name: ADJUST_ACTIONS.increment },
                { name: ADJUST_ACTIONS.decrement },
              ]}
              accessibilityLabel={ITEM_RATING_COPY.label}
              accessibilityRole="adjustable"
              accessibilityValue={{
                min: USER_RATING_RANGE.min,
                max: USER_RATING_RANGE.max,
                now: value,
                text: ITEM_RATING_COPY.mark(value),
              }}
              hasTVPreferredFocus
              onAccessibilityAction={(event) =>
                moveBy(ADJUST_STEPS[event.nativeEvent.actionName] ?? 0)
              }
              onBlur={() => setOnFigure(false)}
              onFocus={() => setOnFigure(true)}
              onPress={() => choose(value)}
              style={styles.stepper}
            >
              <View style={[styles.step, way === -1 && styles.stepLit]}>
                <View
                  style={[
                    styles.minus,
                    { backgroundColor: way === -1 ? palette.ground : palette.text },
                  ]}
                />
              </View>
              <View style={styles.figure}>
                <Text style={styles.number} variant={TEXT_VARIANTS.display}>
                  {value}
                </Text>
                <Text style={styles.scale}>{RATING_SHEET_COPY.outOf}</Text>
              </View>
              <View style={[styles.step, way === 1 && styles.stepLit]}>
                <Icon
                  colour={way === 1 ? palette.ground : palette.text}
                  name={APP_ICONS.plus}
                  size={TV_SIZES.textXl}
                />
              </View>
            </Pressable>
          </TVFocusGuideView>
          <View style={[styles.track, isOnFigure && styles.trackFocused]}>
            <View style={[styles.fill, { width: `${(value / USER_RATING_RANGE.max) * 100}%` }]} />
          </View>
          <View style={styles.buttons}>
            <SheetButton
              icon={APP_ICONS.check}
              onPress={() => choose(value)}
              text={RATING_SHEET_COPY.save}
              tone={BUTTON_TONES.primary}
            />
            {rating.value !== null && (
              <SheetButton
                icon={APP_ICONS.trash}
                onPress={() => choose(null)}
                text={RATING_SHEET_COPY.remove}
                tone={BUTTON_TONES.quiet}
              />
            )}
          </View>
          <Text style={styles.hint}>{RATING_SHEET_COPY.hint}</Text>
        </View>
      </View>
    </Modal>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    panel: { alignItems: 'center', gap: TV_SIZES.space4 },
    caption: {
      color: colours.text,
      fontSize: TV_SIZES.textLg,
      fontWeight: '600',
      letterSpacing: 1,
      textTransform: 'uppercase',
    },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: TV_SIZES.space5 },
    step: {
      width: STEP_SIZE,
      height: STEP_SIZE,
      borderRadius: STEP_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colours.quiet,
    },
    // The way the last press went, lit as a focused plate is.
    stepLit: { backgroundColor: colours.text },
    minus: { width: STEP_SIZE / 4, height: BAR_HEIGHT / 2, borderRadius: BAR_HEIGHT / 4 },
    figure: { flexDirection: 'row', alignItems: 'baseline', gap: TV_SIZES.space1 },
    number: { color: colours.text, fontSize: FIGURE_SIZE, lineHeight: FIGURE_SIZE * LINE_RATIO },
    scale: { color: colours.soft, fontSize: TV_SIZES.textXl },
    track: {
      alignSelf: 'stretch',
      height: BAR_HEIGHT,
      overflow: 'hidden',
      borderRadius: TV_SIZES.radiusPill,
      backgroundColor: colours.track,
      borderWidth: TV_SIZES.tvFocusRing / 2,
      borderColor: 'transparent',
    },
    trackFocused: { borderColor: colours.text },
    fill: { height: '100%', borderRadius: TV_SIZES.radiusPill, backgroundColor: colours.played },
    buttons: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: TV_SIZES.space3,
    },
    button: {
      minHeight: TV_SIZES.controlLarge,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: TV_SIZES.space2,
      paddingHorizontal: TV_SIZES.space4,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
    },
    buttonLabel: { fontSize: TV_SIZES.textLg, fontWeight: 'bold' },
    focused: { borderColor: colours.text },
    hint: { color: colours.soft, fontSize: TV_SIZES.text, textAlign: 'center' },
  }),
)
