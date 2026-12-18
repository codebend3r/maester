import { type SkipStep, formatDuration } from '@raven/core'
import { pressedKeyOf } from '@raven/native/headless'
import { usePreventRemove } from 'expo-router'
import { type ComponentType, useEffect, useRef, useState } from 'react'
import {
  Animated,
  PixelRatio,
  Pressable,
  StyleSheet,
  type TVRemoteEvent,
  useTVEventHandler,
  View,
} from 'react-native'
import Video from 'react-native-video'

import { Text } from '@/layouts/Text'
import {
  type Flash,
  type ShownMark,
  flashOfSkip,
  flashOfToggle,
  shownMarkOf,
} from '@/layouts/centreMark'
import { useFocusOnMount } from '@/layouts/focus'
import { FocusBand } from '@/layouts/FocusBand'
import { CaptionText } from '@/layouts/PlayerCaption'
import { PictureCaptions } from '@/layouts/PlayerPictureCaption'
import { OpeningMark, PlayerNotice } from '@/layouts/PlayerNotice.focus'
import { ChaptersBand } from '@/layouts/PlayerChapters.dpad'
import { IntroCard } from '@/layouts/PlayerIntro.dpad'
import { type IntroOffer, useIntroOffer } from '@/layouts/introOffer'
import { UpNextCard, useUpNextOffer } from '@/layouts/PlayerUpNext.dpad'
import {
  PLAYER_COPY,
  SKIP_DIRECTIONS,
  SKIP_ICONS,
  SKIP_SECONDS,
  SURFACE_STATES,
  type PlayerChromeKit,
  type PlayerChromeProps,
  type SurfaceState,
  surfaceStateOf,
  type VideoSurface,
} from '@/layouts/playerKit'
import {
  CONTROLS_LANDINGS,
  type ControlsLanding,
  REMOTE_HOLDERS,
  controlsLandingOf,
  isSeekingWith,
  remoteAnswerOf,
  remoteHolderOf,
} from '@/layouts/remoteKeys'
import { type PlateView, PlateButton } from '@/layouts/tvControls'
import { requestTVFocus } from '@/layouts/tvFocus'
import { useControlsLinger } from '@/layouts/useControlsLinger'
import { TV_CAPTION_BASE, TV_CAPTION_WIDTH } from '@/player/captionLook'
import { useHeldSeek } from '@/layouts/useHeldSeek'
import { useSkipLadder } from '@/layouts/useSkipLadder'
import { TV_GUTTER, TV_SIZES } from '@/theme/tvSizes'
import { APP_ICONS } from '@/theme/icons'
import { useDpadChromeStyles } from '@/layouts/PlayerChromeStyles.dpad'
import {
  type Focusable,
  Scrubber,
  TrackButton,
  Corner,
  Centre,
  Heading,
} from '@/layouts/PlayerParts.dpad'

// The navigator actions a back press sends, which clear the controls before they leave.
export const BACK_ACTIONS = { goBack: 'GO_BACK', pop: 'POP' } as const

// What hears each of the remote's presses.
type RemoteResponder = (event: TVRemoteEvent) => void

/**
 * Hears the remote through the fork's `useTVEventHandler`, which subscribes again whenever its
 * listener changes; one listener for the chrome's life reads the latest answer instead.
 */
const useRemote = (respond: RemoteResponder) => {
  const latest = useRef(respond)
  useEffect(() => {
    latest.current = respond
  })
  const [listener] = useState(() => (event: TVRemoteEvent) => latest.current(event))
  useTVEventHandler(listener)
}

type ControlsProps = Pick<
  PlayerChromeProps,
  | 'heading'
  | 'transport'
  | 'audio'
  | 'subtitles'
  | 'quality'
  | 'next'
  | 'previous'
  | 'mode'
  | 'channels'
  | 'chapters'
  | 'onBack'
> & {
  // Whether the remote is the controls': each time it comes to them, `landing` asks for the focus.
  hasRemote: boolean
  // Where the focus lands as they come up: the line after a seek, else Play or Pause.
  landing: ControlsLanding
  // Skip intro, after its card has prompted, while the video is still inside the intro; null otherwise.
  intro: IntroOffer | null
  // A skip either way, by the chrome's one ladder.
  onSkip: (direction: SkipStep['direction']) => void
  onScrubbing: (isScrubbing: boolean) => void
  onPicking: (isPicking: boolean) => void
  onBottomHeight: (height: number) => void
}

type LiftedSubtitleStyleOfProps = {
  style: VideoSurface['subtitleStyle']
  // How far the controls reach up from the bottom of the screen, in points; 0 while hidden.
  lift: number
}

/**
 * The player's own subtitles, where it draws them, raised clear of the controls while they
 * show. The player takes its padding in pixels; a platform whose player draws none has no style.
 */
const liftedSubtitleStyleOf = ({
  style,
  lift,
}: LiftedSubtitleStyleOfProps): VideoSurface['subtitleStyle'] =>
  style === undefined
    ? undefined
    : { ...style, paddingBottom: PixelRatio.getPixelSizeForLayoutSize(lift) }

/**
 * The controls over the video, dark in every theme as the web's: Back at the top left, then the
 * title; along the bottom the time and the line, under it the transport centred in a row of its
 * own (back to the start, skip back, Play or Pause half again as large in the middle, skip
 * forward, the next episode or film), and under that the audio, subtitle and quality pickers,
 * centred and named, with the lists they open. Play or Pause takes the remote's focus as they
 * appear, and until it has had it, unless a seek brought them, when the line does; Up from Play
 * reaches the line, where left and right skip, and
 * Down the pickers. Each row is a band, and Back is a band of its own, so Up from anywhere below
 * reaches it.
 */
const Controls = ({
  heading,
  transport,
  audio,
  subtitles,
  quality,
  next,
  previous,
  mode,
  channels,
  chapters,
  intro,
  onBack,
  onScrubbing,
  onPicking,
  onBottomHeight,
  onSkip,
  hasRemote,
  landing,
}: ControlsProps) => {
  const scrubber: Focusable = useRef(null)
  const play: PlateView = useRef(null)
  // On the player's first appearance the screen is still sliding in, when only the preferred focus takes.
  const [isOpening, setOpening] = useState(true)
  const styles = useDpadChromeStyles()
  // The chapters open as the remote reaches their strip below the buttons, and fold as it goes back up.
  const [isChaptersOpen, setChaptersOpen] = useState(false)
  /**
   * Brought back while they fade out, the controls are still drawn, and the hidden state's
   * catcher, which had the focus, goes: the landing asks again. While the up next card is
   * offered its Play now has the remote, and the landing takes it back as the card goes. A seek
   * lands on the line, so left and right keep seeking; nothing moves the focus while they show.
   */
  useEffect(() => {
    if (!hasRemote) return
    const views = {
      [CONTROLS_LANDINGS.play]: play,
      [CONTROLS_LANDINGS.scrubber]: scrubber,
    } as const
    requestTVFocus(views[landing].current)
  }, [hasRemote, landing])
  return (
    <View style={styles.frame}>
      <View style={styles.top}>
        <View style={styles.topStart}>
          <FocusBand>
            <PlateButton
              icon={APP_ICONS.back}
              isOverPicture
              label={PLAYER_COPY.leave}
              onPress={onBack}
            />
          </FocusBand>
          <Heading heading={heading} />
        </View>
        <Corner channels={channels} heading={heading} mode={mode} />
      </View>
      <View
        onLayout={({ nativeEvent }) => onBottomHeight(nativeEvent.layout.height)}
        style={styles.bottom}
      >
        {transport !== null && (
          <View onFocus={() => setChaptersOpen(false)} style={styles.timeline}>
            <Text style={styles.time}>{formatDuration(transport.position)}</Text>
            <View style={styles.scrubberSlot}>
              <Scrubber
                chapters={chapters}
                onScrubbing={onScrubbing}
                transport={transport}
                view={scrubber}
              />
            </View>
            <Text style={styles.time}>{formatDuration(transport.duration)}</Text>
          </View>
        )}
        <FocusBand>
          <View onFocus={() => setChaptersOpen(false)} style={styles.buttons}>
            {transport !== null && (
              <>
                <PlateButton
                  icon={APP_ICONS.skipPrevious}
                  isOverPicture
                  label={previous?.label ?? PLAYER_COPY.restart}
                  onPress={previous?.onPlay ?? (() => transport.onSeek(0))}
                />
                <PlateButton
                  icon={SKIP_ICONS[SKIP_DIRECTIONS.back]}
                  isOverPicture
                  label={PLAYER_COPY.back(SKIP_SECONDS)}
                  onPress={() => onSkip(-1)}
                  text={String(SKIP_SECONDS)}
                />
                <PlateButton
                  icon={transport.isPaused ? APP_ICONS.play : APP_ICONS.pause}
                  isLarge
                  isOverPicture
                  isPreferred={isOpening && landing === CONTROLS_LANDINGS.play}
                  label={transport.isPaused ? PLAYER_COPY.play : PLAYER_COPY.pause}
                  onFocused={() => setOpening(false)}
                  onPress={transport.onTogglePlay}
                  view={play}
                />
                <PlateButton
                  icon={SKIP_ICONS[SKIP_DIRECTIONS.forward]}
                  isOverPicture
                  label={PLAYER_COPY.forward(SKIP_SECONDS)}
                  onPress={() => onSkip(1)}
                  text={String(SKIP_SECONDS)}
                />
              </>
            )}
            {next !== null && (
              <PlateButton
                icon={APP_ICONS.skipNext}
                isOverPicture
                label={next.label}
                onPress={next.onPlay}
              />
            )}
            {intro !== null && (
              <PlateButton
                isOverPicture
                label={intro.label}
                onPress={intro.onPress}
                text={intro.label}
              />
            )}
          </View>
        </FocusBand>
        <FocusBand>
          <View onFocus={() => setChaptersOpen(false)} style={styles.buttons}>
            {audio !== null && (
              <TrackButton
                icon={APP_ICONS.volume}
                label={PLAYER_COPY.audio}
                onPicking={onPicking}
                picker={audio}
              />
            )}
            {subtitles !== null && (
              <TrackButton
                icon={APP_ICONS.captions}
                label={PLAYER_COPY.subtitles}
                onPicking={onPicking}
                picker={subtitles}
              />
            )}
            {quality !== null && (
              <TrackButton
                icon={APP_ICONS.settings}
                label={PLAYER_COPY.quality}
                onPicking={onPicking}
                picker={quality}
              />
            )}
          </View>
        </FocusBand>
        {transport !== null && (
          <ChaptersBand
            chapters={chapters}
            isOpen={isChaptersOpen}
            onChoose={(start) => {
              transport.onSeek(start)
              setChaptersOpen(false)
              requestTVFocus(scrubber.current)
            }}
            onOpen={() => setChaptersOpen(true)}
            position={transport.position}
          />
        )}
      </View>
    </View>
  )
}

type ControlsCatcherProps = { onPress: () => void }

// While the controls are hidden, the one thing on screen to hold the remote's focus.
const ControlsCatcher = ({ onPress }: ControlsCatcherProps) => {
  const catcher: Focusable = useRef(null)
  useFocusOnMount({ view: catcher })
  return (
    <Pressable
      ref={catcher}
      accessibilityLabel={PLAYER_COPY.showControls}
      accessibilityRole="button"
      onPress={onPress}
      style={StyleSheet.absoluteFill}
    />
  )
}

type ShownKeyOfProps = ShownMark & { count: number }

// What tells one showing of the middle mark from the next: a flash counts, so the same twice starts afresh.
const shownKeyOf = ({ mark, isFading, count }: ShownKeyOfProps): string =>
  isFading ? `${mark}:${count}` : mark

type DpadPlayerProps = PlayerChromeProps

// The last press's flash in the middle, counted so the same one twice starts afresh.
type CountedFlash = Flash & { count: number }

/**
 * raven's own controls over ExoPlayer, driven by the d-pad. They fade once the video has played
 * untouched for the viewer's linger, and any key brings them back; they stay up while it is
 * paused, opening or ended, while a picker's list is open, and while left or right is held,
 * until the key comes up and the video plays on. The middle of the picture says what each press
 * did: a skip's way and a play flash and fade, the pause stays while the video is paused. Hidden, left and right still skip
 * ten seconds, and the remote's play, rewind and fast forward keys work wherever the focus is.
 * The subtitles stand over the video whether or not the controls are, clear of them while they
 * show: raven's own cues on Apple TV, the player's on Android TV. From the credits on, the up
 * next card stands at the bottom right, hidden controls or not, with the remote on its Play now;
 * over an intro's first seconds Skip intro stands there the same way, and the controls carry it
 * for the rest of the intro.
 */
const DpadPlayer = ({
  heading,
  surface,
  notice,
  isOpening,
  caption,
  captionStyle,
  pictures,
  transport,
  audio,
  subtitles,
  quality,
  next,
  previous,
  mode,
  channels,
  intro,
  credits,
  chapters,
  onBack,
}: DpadPlayerProps) => {
  // Only the remote's handler reads whether the line has the focus, so it is no render's concern.
  const isScrubbing = useRef(false)
  const [isPicking, setPicking] = useState(false)
  const [bottomHeight, setBottomHeight] = useState(0)
  const styles = useDpadChromeStyles()
  // The last press's flash, counted so the same one twice starts afresh.
  const [flash, setFlash] = useState<CountedFlash | null>(null)
  const flashOf = (flashed: Flash | null) => {
    if (flashed !== null) setFlash((was) => ({ ...flashed, count: (was?.count ?? 0) + 1 }))
  }
  // Every skip, the remote's keys and the plates alike, climbs one ladder: 10, then 20 and 30.
  const skip = useSkipLadder({ transport })
  const skipBy = (direction: SkipStep['direction']) => {
    const step = skip(direction)
    if (step !== null) flashOf(flashOfSkip(step))
  }
  // Whether the remote is on drawn buttons, as its handler reads it when a key goes down.
  const isOnButtonsNow = useRef(false)
  const held = useHeldSeek({
    transport,
    isSeeking: () =>
      isSeekingWith({ isShown: isOnButtonsNow.current, isScrubbing: isScrubbing.current }),
  })
  // Paused or playing, the TV's controls go after the linger, so a paused picture clears.
  const { isVisible, isDrawn, opacity, show, hide } = useControlsLinger({
    canFade: transport !== null,
    isHeld: isPicking || held.isHolding,
  })
  const offer = useUpNextOffer({ next, transport, credits })
  const introOffer = useIntroOffer({ intro, transport })
  const isIntroPrompting = !!introOffer?.isPrompting
  // On a card's buttons, as on the controls', left and right move the focus rather than seek.
  const holder = remoteHolderOf({ isVisible, isUpNextOffered: offer !== null, isIntroPrompting })
  const isOnButtons = holder !== REMOTE_HOLDERS.catcher

  // The line goes with the controls, and its blur may not be heard as it does.
  useEffect(() => {
    isOnButtonsNow.current = isOnButtons
    if (!isVisible) isScrubbing.current = false
  }, [isVisible, isOnButtons])

  /**
   * Back clears the controls first, for an unobstructed picture, and only a second press leaves.
   * The navigator holds the pop (`usePreventRemove`), never `BackHandler`, which would take Menu
   * from tvOS's native stack. A picker's open list is its own to close, and anything but a pop
   * (the next episode's replace) goes straight through.
   */
  const [isLeaving, setLeaving] = useState(false)
  const disablePrevention = usePreventRemove(
    isVisible && !isPicking && !isLeaving,
    ({ data, repeat }) => {
      if (Object.values(BACK_ACTIONS).some((back) => back === data.action.type)) {
        hide()
        return
      }
      setLeaving(true)
      repeat()
    },
  )
  const leave = () => {
    setLeaving(true)
    disablePrevention()
    onBack()
  }

  // Where the focus lands as the controls next come up, set by the press that brings them.
  const [landing, setLanding] = useState<ControlsLanding>(CONTROLS_LANDINGS.play)
  const showFrom = (isSeek: boolean) => {
    if (!isOnButtons) setLanding(controlsLandingOf({ isSeek }))
    show()
  }

  useRemote((event) => {
    if (held.respond(event)) {
      showFrom(true)
      return
    }
    const key = pressedKeyOf(event)
    if (key === null) return
    if (transport === null) {
      showFrom(false)
      return
    }
    const { skip: way, shouldTogglePlay } = remoteAnswerOf({
      key,
      isShown: isOnButtons,
      isScrubbing: isScrubbing.current,
      isPaused: transport.isPaused,
    })
    showFrom(way !== null)
    if (way !== null) skipBy(way)
    if (!shouldTogglePlay) return
    flashOf(flashOfToggle(transport.isPaused))
    transport.onTogglePlay()
  })

  // Play and Pause on the plate and a press on the line flash as the remote's keys do.
  const controlled =
    held.transport === null
      ? null
      : {
          ...held.transport,
          onTogglePlay: () => {
            flashOf(flashOfToggle(held.transport?.isPaused ?? false))
            held.transport?.onTogglePlay()
          },
        }
  const shown = shownMarkOf({
    // The pause mark goes with the controls, so a paused picture is clear.
    isPaused: (transport?.isPaused ?? false) && isVisible,
    held: held.direction,
    flash,
  })
  const shownKey = shown === null ? null : shownKeyOf({ ...shown, count: flash?.count ?? 0 })
  // How far the subtitles, raven's cues or the player's own, rise to stand clear of the controls.
  const lift = isVisible ? bottomHeight + TV_SIZES.space4 : 0

  return (
    <View style={styles.root}>
      {surface !== null && (
        <Video
          {...surface}
          controls={false}
          resizeMode="contain"
          style={StyleSheet.absoluteFill}
          subtitleStyle={liftedSubtitleStyleOf({
            style: surface.subtitleStyle,
            lift,
          })}
        />
      )}
      <PictureCaptions cues={pictures} />
      {isOpening && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <OpeningMark />
        </View>
      )}
      {holder === REMOTE_HOLDERS.catcher && <ControlsCatcher onPress={() => showFrom(false)} />}
      {notice !== null && (
        <View pointerEvents="none" style={styles.noticeSlot}>
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {notice}
          </Text>
        </View>
      )}
      {isDrawn && (
        <Animated.View
          accessibilityElementsHidden={!isVisible}
          importantForAccessibility={isVisible ? 'auto' : 'no-hide-descendants'}
          style={[StyleSheet.absoluteFill, { opacity }]}
        >
          <View pointerEvents="none" style={styles.scrim} />
          <Controls
            audio={audio}
            channels={channels}
            heading={heading}
            mode={mode}
            next={next}
            previous={previous}
            onBack={leave}
            onBottomHeight={setBottomHeight}
            onPicking={setPicking}
            onSkip={skipBy}
            quality={quality}
            hasRemote={holder === REMOTE_HOLDERS.controls}
            landing={landing}
            onScrubbing={(isOnLine) => {
              isScrubbing.current = isOnLine
            }}
            subtitles={subtitles}
            transport={controlled}
            chapters={chapters}
            intro={isIntroPrompting ? null : introOffer}
          />
        </Animated.View>
      )}
      {shown !== null && shownKey !== null && <Centre key={shownKey} {...shown} />}
      {offer !== null && <UpNextCard lift={lift} offer={offer} />}
      {holder === REMOTE_HOLDERS.intro && introOffer !== null && (
        <IntroCard lift={lift} offer={introOffer} />
      )}
      {caption !== null && (
        <View
          pointerEvents="none"
          style={[styles.captionSlot, { paddingBottom: TV_GUTTER + lift }]}
        >
          <CaptionText
            baseSize={TV_CAPTION_BASE}
            caption={caption}
            look={captionStyle}
            maxWidth={TV_CAPTION_WIDTH}
          />
        </View>
      )}
    </View>
  )
}

const PLAYER_VIEWS = {
  [SURFACE_STATES.waiting]: PlayerNotice,
  [SURFACE_STATES.ready]: DpadPlayer,
} as const satisfies Record<SurfaceState, ComponentType<PlayerChromeProps>>

// The TV's notice while there is nothing to play, then raven's controls over the video.
const PlayerChrome = (props: PlayerChromeProps) => {
  const PlayerView = PLAYER_VIEWS[surfaceStateOf(props.surface)]
  return <PlayerView {...props} />
}

/**
 * Android TV's player: raven's controls, which the d-pad drives. ExoPlayer draws the subtitles
 * itself, text and picture alike, on its own clock, as Plex's player does, so a busy app never
 * holds a line back.
 */
export const dpadPlayerChrome: PlayerChromeKit = {
  PlayerChrome,
  shouldDrawCaptions: false,
  canDrawPictureSubtitles: true,
}

/**
 * Apple TV's player: the same controls, which the Siri Remote drives through the same events,
 * with raven's subtitles. AVPlayer draws no picture subtitles, so those are burned in by the
 * server there.
 */
export const tvosPlayerChrome: PlayerChromeKit = {
  PlayerChrome,
  shouldDrawCaptions: true,
  canDrawPictureSubtitles: false,
}
