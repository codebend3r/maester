import type { SkipStep } from '@raven/core'
import type { ComponentType, ReactElement, ReactNode } from 'react'
import { Pressable, View } from 'react-native'

import type { IntroOffer } from '@/layouts/introOffer'
import {
  BUTTON_FACES,
  IconButton,
  PickerButton,
  RepeatButton,
  SkipButton,
} from '@/layouts/PlayerButtons.touch'
import {
  BAR_LAYOUTS,
  type BarLayout,
  ICON_SIZES,
  barLayoutOf,
  runWidthOf,
  useTouchChromeStyles,
} from '@/layouts/PlayerChromeStyles.touch'
import {
  PLAYER_COPY,
  type PlayerChromeProps,
  SKIP_DIRECTIONS,
  SKIP_SECONDS,
  type Transport,
} from '@/layouts/playerKit'
import { Timeline } from '@/layouts/PlayerTimeline.touch'
import { VolumeControl } from '@/layouts/PlayerVolume.touch'
import { Text } from '@/layouts/Text'
import { SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'

// The touch chrome's bar: the line to drag along over the transport and the tools.

// What a test finds the row of the transport and the tools by.
export const TRANSPORT_BAR_TEST_ID = 'transport-bar'

// Back to the start, skip back, Play or Pause and skip forward, which always stand; Next joins them.
const TRANSPORT_BUTTONS = 4

// What React tells the speaker and Repeat by among the tools; each picker goes by its label.
const TOOL_KEYS = { volume: 'volume', repeat: 'repeat' } as const

type IntroButtonProps = { offer: IntroOffer }

// Skip intro (or Undo skip) on the player's glass, its words said as they read.
const IntroButton = ({ offer }: IntroButtonProps) => {
  const styles = useTouchChromeStyles()
  return (
    <View pointerEvents="box-none" style={styles.introSlot}>
      <Pressable
        accessibilityLabel={offer.label}
        accessibilityRole="button"
        hitSlop={SIZES.space1}
        onPress={offer.onPress}
        style={({ pressed }) => [styles.intro, pressed && styles.pressed]}
      >
        <Text style={styles.introText}>{offer.label}</Text>
      </Pressable>
    </View>
  )
}

type ButtonRunProps = {
  // Held upright a run spreads along the screen's width.
  isUpright: boolean
  children: ReactNode
}

// A run of round buttons. It takes no touch of its own, so a finger between two is on the picture.
const ButtonRun = ({ isUpright, children }: ButtonRunProps) => {
  const styles = useTouchChromeStyles()
  return (
    <View pointerEvents="box-none" style={[styles.run, isUpright && styles.spread]}>
      {children}
    </View>
  )
}

type TransportButtonsProps = Pick<PlayerChromeProps, 'next' | 'previous'> &
  Pick<ButtonRunProps, 'isUpright'> & {
    transport: Transport
    // A skip either way, by the chrome's one ladder.
    onSkip: (direction: SkipStep['direction']) => void
  }

/**
 * Back to the start, skip back, play or pause, skip forward (ten seconds, further when pressed
 * quickly) and next. Held upright, Play or Pause is solid and keeps the middle of the row whether
 * or not anything is next.
 */
const TransportButtons = ({
  transport: { isPaused, onTogglePlay, onSeek },
  next,
  previous,
  isUpright,
  onSkip,
}: TransportButtonsProps) => {
  const styles = useTouchChromeStyles()
  return (
    <ButtonRun isUpright={isUpright}>
      <IconButton
        icon={APP_ICONS.skipPrevious}
        label={previous?.label ?? PLAYER_COPY.restart}
        onPress={previous?.onPlay ?? (() => onSeek(0))}
        size={ICON_SIZES.transport}
      />
      <SkipButton
        direction={SKIP_DIRECTIONS.back}
        label={PLAYER_COPY.back(SKIP_SECONDS)}
        onPress={() => onSkip(-1)}
      />
      <IconButton
        face={isUpright ? BUTTON_FACES.solid : BUTTON_FACES.clear}
        icon={isPaused ? APP_ICONS.play : APP_ICONS.pause}
        label={isPaused ? PLAYER_COPY.play : PLAYER_COPY.pause}
        onPress={onTogglePlay}
        size={ICON_SIZES.play}
      />
      <SkipButton
        direction={SKIP_DIRECTIONS.forward}
        label={PLAYER_COPY.forward(SKIP_SECONDS)}
        onPress={() => onSkip(1)}
      />
      {next === null && isUpright && <View pointerEvents="none" style={styles.round} />}
      {next !== null && (
        <IconButton
          icon={APP_ICONS.skipNext}
          label={next.label}
          onPress={next.onPlay}
          size={ICON_SIZES.transport}
        />
      )}
    </ButtonRun>
  )
}

type BarViewProps = {
  transport: ReactNode
  tools: ReactNode
  // How wide the tools stand in one row.
  toolsWidth: number
}

/**
 * The transport between two equal sides, the tools on the right one, which is never narrower than
 * they are, so on a narrow screen the transport moves left rather than lying under them.
 */
const BesideBar = ({ transport, tools, toolsWidth }: BarViewProps) => {
  const styles = useTouchChromeStyles()
  return (
    <View pointerEvents="box-none" style={styles.bar} testID={TRANSPORT_BAR_TEST_ID}>
      <View pointerEvents="none" style={styles.side} />
      {transport}
      <View pointerEvents="box-none" style={[styles.side, { minWidth: toolsWidth }]}>
        {tools}
      </View>
    </View>
  )
}

// The tools on a row of their own under the transport.
const StackedBar = ({ transport, tools }: BarViewProps) => {
  const styles = useTouchChromeStyles()
  return (
    <View pointerEvents="box-none" style={styles.stackedBar} testID={TRANSPORT_BAR_TEST_ID}>
      {transport}
      {tools}
    </View>
  )
}

const BAR_VIEWS = {
  [BAR_LAYOUTS.beside]: BesideBar,
  [BAR_LAYOUTS.stacked]: StackedBar,
} as const satisfies Record<BarLayout, ComponentType<BarViewProps>>

type TransportControlsProps = Pick<
  PlayerChromeProps,
  'audio' | 'subtitles' | 'quality' | 'repeat'
> &
  TransportButtonsProps & {
    // Whether the controls are up: the volume slider goes with them.
    isShown: boolean
    // The width the controls have, inside the safe area.
    room: number
    // Skip intro, or Undo skip, while the intro offers one; null otherwise.
    intro: IntroOffer | null
  }

/**
 * The web's bar: the line to drag along, then the transport in the middle of the screen as on the
 * TVs, with the volume and the glass icons for subtitles, audio, quality and Repeat beside it or,
 * by `barLayoutOf`, under it. iOS plays full screen and enters Picture in Picture by itself as
 * the app is left, so there is no button for either. Its rows take no touch of their own
 * (`box-none`), so a finger between two buttons is on the picture, where it taps and holds as
 * anywhere else.
 */
export const TransportControls = ({
  audio,
  subtitles,
  quality,
  repeat,
  isShown,
  room,
  intro,
  ...buttons
}: TransportControlsProps) => {
  const { transport, next, isUpright } = buttons
  const styles = useTouchChromeStyles()
  const pickers = [
    { icon: APP_ICONS.captions, label: PLAYER_COPY.subtitles, picker: subtitles },
    { icon: APP_ICONS.headphones, label: PLAYER_COPY.audio, picker: audio },
    { icon: APP_ICONS.settings, label: PLAYER_COPY.quality, picker: quality },
  ].flatMap(({ picker, ...look }) => (picker === null ? [] : [{ ...look, picker }]))
  // One element to a round button, since the bar's layout goes by how many there are.
  const tools: ReactElement[] = [
    <VolumeControl isShown={isShown} key={TOOL_KEYS.volume} />,
    ...pickers.map((picker) => <PickerButton key={picker.label} {...picker} />),
    ...(repeat === null ? [] : [<RepeatButton key={TOOL_KEYS.repeat} repeat={repeat} />]),
  ]
  const toolCount = tools.length
  const transportCount = TRANSPORT_BUTTONS + (next === null ? 0 : 1)
  const Bar = BAR_VIEWS[barLayoutOf({ isUpright, room, transportCount, toolCount })]
  return (
    <View pointerEvents="box-none" style={styles.bottom}>
      {intro !== null && <IntroButton offer={intro} />}
      <Timeline
        duration={transport.duration}
        isUpright={isUpright}
        onSeek={transport.onSeek}
        position={transport.position}
      />
      <Bar
        tools={<ButtonRun isUpright={isUpright}>{tools}</ButtonRun>}
        toolsWidth={runWidthOf(toolCount)}
        transport={<TransportButtons {...buttons} />}
      />
    </View>
  )
}
