import { type SkipStep, formatDuration } from '@raven/core'
import { Icon } from '@raven/native'
import { useClock, usePlayerPrefs } from '@raven/ui/headless'
import { type IconName, volumeIconOf } from '@raven/ui/iconDrawings'
import { type ComponentRef, useRef, useState } from 'react'
import { type GestureResponderEvent, Pressable, View } from 'react-native'

import { TouchFactChips } from '@/layouts/FactChips'
import { type Hold, holdPropsOf } from '@/layouts/holdProps'
import { pickerLabelOf } from '@/layouts/gridKit'
import { openPickerSheet } from '@/layouts/Picker.touch'
import {
  PLAYER_COPY,
  type PlayerChromeProps,
  SKIP_DIRECTIONS,
  SKIP_ICONS,
  SKIP_SECONDS,
  type SkipDirection,
  type TrackPicker,
  type Transport,
  cornerFactsOf,
} from '@/layouts/playerKit'
import type { IntroOffer } from '@/layouts/introOffer'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { TitleArt } from '@/layouts/TitleArt'
import { useScrub } from '@/layouts/useScrub'
import { VOLUME_ACTION_LIST, volumeAfterAction, volumeAtY } from '@/layouts/volumeKit'
import { SIZES } from '@/theme/appTheme'
import { useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'
import {
  ICON_SIZES,
  LOGO_HEIGHT,
  SCRUBBER_REACH,
  useTouchChromeStyles,
} from '@/layouts/PlayerChromeStyles.touch'

// The touch chrome's parts: the line, its buttons and skips, the volume, the track pickers, the title art and the corner.

type ScrubberProps = Pick<Transport, 'position' | 'onSeek'> & { duration: number }

/**
 * Where the video is, as a line to drag along: the finger's spot shows as it moves and is sought
 * on letting go. VoiceOver reads it as the time of the length, and skips by a swipe.
 */
const Scrubber = ({ position, duration, onSeek }: ScrubberProps) => {
  const styles = useTouchChromeStyles()
  const { share, lineProps } = useScrub({ position, duration, onSeek, inset: 0, canDrag: true })
  return (
    <View {...lineProps} hitSlop={SCRUBBER_REACH} style={styles.scrubber}>
      <View pointerEvents="none" style={styles.line}>
        <View style={[styles.played, { width: share }]} />
      </View>
      <View pointerEvents="none" style={[styles.thumb, { left: share }]} />
    </View>
  )
}

type IconButtonProps = {
  icon: IconName
  label: string
  size: number
  isGlass?: boolean
  onPress: () => void
  // A second way the button is used, by holding it; the screen reader offers it as an action.
  hold?: Hold
}

// A round button wearing only the web's icon for it, said aloud by its label; glass where the web's is.
export const IconButton = ({
  icon,
  label,
  size,
  isGlass = false,
  onPress,
  hold,
}: IconButtonProps) => {
  const styles = useTouchChromeStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  return (
    <Pressable
      {...holdPropsOf(hold)}
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={SIZES.space1}
      onPress={onPress}
      style={({ pressed }) => [styles.round, isGlass && styles.glass, pressed && styles.pressed]}
    >
      <Icon colour={colour} name={icon} size={size} />
    </Pressable>
  )
}

type SkipButtonProps = { direction: SkipDirection; label: string; onPress: () => void }

// A skip as Plex draws it: a circle open at the top with an arrowhead, the seconds set inside.
const SkipButton = ({ direction, label, onPress }: SkipButtonProps) => {
  const styles = useTouchChromeStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={SIZES.space1}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      <View style={styles.skipIcon}>
        <Icon colour={colour} name={SKIP_ICONS[direction]} size={ICON_SIZES.skip} />
        <Text style={styles.skipSeconds}>{String(SKIP_SECONDS)}</Text>
      </View>
    </Pressable>
  )
}

type VolumeSliderProps = { shown: number; onVolume: (volume: number) => void }

/**
 * The volume as a line standing up, on a glass plate over its speaker: full at the top, silent at
 * the foot, set by a finger anywhere on it. VoiceOver reads it as a percentage and moves it by a
 * swipe.
 */
const VolumeSlider = ({ shown, onVolume }: VolumeSliderProps) => {
  const [height, setHeight] = useState(0)
  const styles = useTouchChromeStyles()
  const drag = (event: GestureResponderEvent) =>
    onVolume(volumeAtY({ y: event.nativeEvent.locationY, height }))
  const share: `${number}%` = `${shown * 100}%`
  return (
    <View
      accessible
      accessibilityActions={VOLUME_ACTION_LIST}
      accessibilityLabel={PLAYER_COPY.volume}
      accessibilityRole="adjustable"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(shown * 100) }}
      onAccessibilityAction={({ nativeEvent }) =>
        onVolume(volumeAfterAction({ volume: shown, name: nativeEvent.actionName }))
      }
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={drag}
      onResponderMove={drag}
      onStartShouldSetResponder={() => true}
      style={styles.volumeSlider}
    >
      <View pointerEvents="none" style={styles.upright}>
        <View style={[styles.filled, { height: share }]} />
      </View>
      <View pointerEvents="none" style={[styles.uprightThumb, { bottom: share }]} />
    </View>
  )
}

type VolumeControlProps = {
  // Whether the controls are up: the slider goes with them.
  isShown: boolean
}

/**
 * The speaker, which mutes, in a slot of its own width. Held, it opens the volume slider standing
 * over it, which a second hold, or the controls going, puts away; so the slider never lies over
 * the glass icons beside it, as the web's horizontal one did at full volume.
 */
const VolumeControl = ({ isShown }: VolumeControlProps) => {
  const [isOpen, setOpen] = useState(false)
  const [wasShown, setWasShown] = useState(isShown)
  const styles = useTouchChromeStyles()
  const volume = usePlayerPrefs((prefs) => prefs.volume)
  const isMuted = usePlayerPrefs((prefs) => prefs.muted)
  const setVolume = usePlayerPrefs((prefs) => prefs.setVolume)
  // The slider goes with the controls, settled as they change rather than a render later.
  if (wasShown !== isShown) {
    setWasShown(isShown)
    if (!isShown) setOpen(false)
  }
  const shown = isMuted ? 0 : volume
  return (
    <View style={styles.volumeSlot}>
      {isOpen && (
        <View style={styles.volumePlate}>
          <VolumeSlider
            onVolume={(next) => setVolume({ volume: next, muted: false })}
            shown={shown}
          />
        </View>
      )}
      <IconButton
        hold={{
          label: PLAYER_COPY.volumeAction,
          hint: PLAYER_COPY.volumeHint,
          onHold: () => setOpen((open) => !open),
        }}
        icon={volumeIconOf({ volume, isMuted })}
        label={isMuted ? PLAYER_COPY.unmute : PLAYER_COPY.mute}
        onPress={() => setVolume({ volume, muted: !isMuted })}
        size={ICON_SIZES.pill}
      />
    </View>
  )
}

type PickerButtonProps = {
  icon: IconName
  label: string
  picker: TrackPicker
}

// A track picker as a glass icon, said with its choice, opening the system's dark sheet beside it.
const PickerButton = ({ icon, label, picker }: PickerButtonProps) => {
  const anchor = useRef<ComponentRef<typeof View>>(null)
  const styles = useTouchChromeStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  const props = { ...picker, label, isOverPicture: true }
  return (
    <Pressable
      ref={anchor}
      accessibilityLabel={pickerLabelOf(props)}
      accessibilityRole="button"
      hitSlop={SIZES.space1}
      onPress={() => openPickerSheet({ ...props, anchor })}
      style={({ pressed }) => [styles.round, styles.glass, pressed && styles.pressed]}
    >
      <Icon colour={colour} name={icon} size={ICON_SIZES.pill} />
    </Pressable>
  )
}

type TransportControlsProps = Pick<
  PlayerChromeProps,
  'audio' | 'subtitles' | 'quality' | 'next' | 'previous'
> & {
  transport: Transport
  isShown: boolean
  // Whether the tools take a centred row under the transport, as held upright.
  areToolsBelow: boolean
  // Skip intro, or Undo skip, while the intro offers one; null otherwise.
  intro: IntroOffer | null
  // A skip either way, by the chrome's one ladder.
  onSkip: (direction: SkipStep['direction']) => void
}

type IntroButtonProps = { offer: IntroOffer }

// Skip intro (or Undo skip) on the player's glass, its words said as they read.
const IntroButton = ({ offer }: IntroButtonProps) => {
  const styles = useTouchChromeStyles()
  return (
    <View style={styles.introSlot}>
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

/**
 * The web's bar: the time over the line to drag along, then back to the start, skip back, play
 * or pause, skip forward (ten seconds, further when pressed quickly) and next, in the middle of
 * the screen as on the TVs, with the volume and the glass icons for subtitles, audio and quality
 * at the right, or held upright on a centred row of their own under the transport. iOS plays
 * full screen and enters Picture in Picture by itself as the app is left, so there is no
 * button for either.
 */
export const TransportControls = ({
  transport,
  audio,
  subtitles,
  quality,
  next,
  previous,
  isShown,
  areToolsBelow,
  intro,
  onSkip,
}: TransportControlsProps) => {
  const { isPaused, position, duration, onTogglePlay, onSeek } = transport
  const length = duration ?? 0
  const styles = useTouchChromeStyles()
  /**
   * Beside, the transport stands between two equal sides, the tools on the right one, which is
   * never narrower than the tools (each a round button), so on a narrow screen the transport
   * moves left rather than lying under them; below, both centred.
   */
  const toolCount = 1 + [subtitles, audio, quality].filter((picker) => picker !== null).length
  const toolsWidth = toolCount * SIZES.controlLarge + (toolCount - 1) * SIZES.space1
  const bar = areToolsBelow
    ? { row: styles.stackedBar, side: null }
    : { row: styles.bar, side: [styles.side, { minWidth: toolsWidth }] }
  const tools = (
    <View style={styles.run}>
      <VolumeControl isShown={isShown} />
      {subtitles !== null && (
        <PickerButton icon={APP_ICONS.captions} label={PLAYER_COPY.subtitles} picker={subtitles} />
      )}
      {audio !== null && (
        <PickerButton icon={APP_ICONS.headphones} label={PLAYER_COPY.audio} picker={audio} />
      )}
      {quality !== null && (
        <PickerButton icon={APP_ICONS.settings} label={PLAYER_COPY.quality} picker={quality} />
      )}
    </View>
  )
  return (
    <View style={styles.bottom}>
      {intro !== null && <IntroButton offer={intro} />}
      <View style={styles.timeline}>
        <Text style={styles.time}>{formatDuration(position)}</Text>
        <View style={styles.scrubberSlot}>
          <Scrubber duration={length} onSeek={onSeek} position={position} />
        </View>
        <Text style={styles.time}>{formatDuration(duration)}</Text>
      </View>
      <View style={bar.row}>
        {!areToolsBelow && <View style={styles.side} />}
        <View style={styles.run}>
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
          {next !== null && (
            <IconButton
              icon={APP_ICONS.skipNext}
              label={next.label}
              onPress={next.onPlay}
              size={ICON_SIZES.transport}
            />
          )}
        </View>
        {bar.side === null ? tools : <View style={bar.side}>{tools}</View>}
      </View>
    </View>
  )
}

type PlayerLogoProps = Pick<PlayerChromeProps, 'heading' | 'title'> & {
  // How many lines its name in type wraps to.
  lines: number
  // The widest it may run.
  maxWidth: number
}

/**
 * What is playing, beside Back in the top left corner, fading in and out with the controls: the
 * show's or the film's title art, or its name where there is none, and an episode's season and
 * number under it, as wide and as many lines as the chrome's layout gives it.
 */
export const PlayerLogo = ({ heading, title, lines, maxWidth }: PlayerLogoProps) => {
  const styles = useTouchChromeStyles()
  const name = heading.show ?? (heading.title === '' ? title : heading.title)
  return (
    name !== '' && (
      <View accessibilityRole="header" style={styles.logo}>
        <TitleArt
          height={LOGO_HEIGHT}
          logo={heading.logo}
          maxWidth={maxWidth}
          name={name}
          lines={lines}
          textStyle={styles.title}
        />
        {heading.place !== null && (
          <Text numberOfLines={1} style={styles.place}>
            {heading.place}
          </Text>
        )}
      </View>
    )
  )
}

type CornerProps = Pick<PlayerChromeProps, 'mode' | 'heading' | 'channels'> & {
  // Held upright, the time of day is set smaller.
  isSmall: boolean
}

/**
 * The top right corner, as the TV player's: the time of day, the picture's chips, then how the
 * video plays on a line of its own, read out together. It stays there held either way, its time
 * of day set smaller upright.
 */
export const Corner = ({ mode, heading, channels, isSmall }: CornerProps) => {
  const styles = useTouchChromeStyles()
  const { clock, chips, way, label } = cornerFactsOf({
    mode,
    heading,
    channels,
    clock: useClock(),
  })
  return (
    <View accessibilityLabel={label} accessible style={styles.corner}>
      <Text
        variant={TEXT_VARIANTS.display}
        numberOfLines={1}
        style={[styles.clock, isSmall && styles.smallClock]}
      >
        {clock}
      </Text>
      {chips.length > 0 && <TouchFactChips parts={chips} />}
      {way !== null && (
        <View style={styles.wayChip}>
          <Text style={styles.wayText}>{way}</Text>
        </View>
      )}
    </View>
  )
}
