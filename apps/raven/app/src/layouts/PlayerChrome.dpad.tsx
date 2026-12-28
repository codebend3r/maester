import { pressedKeyOf } from '@raven/native/headless'
import { usePreventRemove } from 'expo-router'
import { type ComponentType, useRef, useState } from 'react'
import { Animated, PixelRatio, Pressable, StyleSheet, View } from 'react-native'
import Video from 'react-native-video'

import { Text } from '@/layouts/Text'
import { useFocusOnMount } from '@/layouts/focus'
import { CaptionText } from '@/layouts/PlayerCaption'
import { PictureCaptions } from '@/layouts/PlayerPictureCaption'
import { OpeningMark, PlayerNotice } from '@/layouts/PlayerNotice.focus'
import { Controls } from '@/layouts/PlayerControls.dpad'
import { IntroCard } from '@/layouts/PlayerIntro.dpad'
import { useIntroOffer } from '@/layouts/introOffer'
import { UpNextCard, useUpNextOffer } from '@/layouts/PlayerUpNext.dpad'
import {
  PLAYER_COPY,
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
  REMOTE_SPOTS,
  type RemoteSpot,
  canHoldAt,
  remoteAnswerOf,
  remoteHolderOf,
} from '@/layouts/remoteKeys'
import { requestTVFocus } from '@/layouts/tvFocus'
import { useControlsLinger } from '@/layouts/useControlsLinger'
import { TV_CAPTION_BASE, TV_CAPTION_WIDTH } from '@/player/captionLook'
import { useHeldSeek } from '@/layouts/useHeldSeek'
import { useRemote } from '@/layouts/useRemote'
import { useSkipMark } from '@/layouts/useSkipMark'
import { TV_GUTTER, TV_SIZES } from '@/theme/tvSizes'
import { DPAD_SHADES, FRAME_EDGES, useDpadChromeStyles } from '@/layouts/PlayerChromeStyles.dpad'
import { PlayerShade } from '@/layouts/PlayerShade'
import { FilmStrip } from '@/layouts/PlayerFilmStrip.dpad'
import { READOUT_HEIGHT, SkipMark } from '@/layouts/PlayerSeekMarks.dpad'
import type { Focusable } from '@/layouts/PlayerButtons.dpad'

// The navigator actions a back press sends, which clear the controls before they leave.
export const BACK_ACTIONS = { goBack: 'GO_BACK', pop: 'POP' } as const

type LiftedSubtitleStyleOfProps = {
  style: VideoSurface['subtitleStyle']
  // How far the controls reach up from the bottom of the screen, in points; 0 while hidden.
  lift: number
  // Whether they give way for now, as to the film strip.
  isUnseen: boolean
}

/**
 * The player's own subtitles, where it draws them, raised clear of the controls while they
 * show, and out of sight under the film strip. The player takes its padding in pixels; a platform
 * whose player draws none has no style.
 */
const liftedSubtitleStyleOf = ({
  style,
  lift,
  isUnseen,
}: LiftedSubtitleStyleOfProps): VideoSurface['subtitleStyle'] => {
  if (style === undefined) return undefined
  return {
    ...style,
    paddingBottom: PixelRatio.getPixelSizeForLayoutSize(lift),
    opacity: isUnseen ? 0 : 1,
  }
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

type DpadPlayerProps = Omit<PlayerChromeProps, 'onBack'>

/**
 * raven's own controls over ExoPlayer, driven by the d-pad. They fade once left untouched for the
 * viewer's linger, paused or playing, and any key brings them back; they stay up until there is a
 * video to drive, while a picker's list is open, and while left or right is held, until the key
 * comes up and the video plays on if it was playing. A hold stands the picture still under a strip
 * of the video's frames with its speed and time (`FilmStrip`), or, until the server has made any,
 * with both riding the line, and a skip says how far it went over the half of the picture its way
 * points to. Hidden, left and right still skip ten seconds; a hold runs from the buttons too; and
 * the remote's play, rewind and fast forward keys work wherever the focus is.
 *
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
  film,
}: DpadPlayerProps) => {
  const [spot, setSpot] = useState<RemoteSpot>(REMOTE_SPOTS.buttons)
  const [isPicking, setPicking] = useState(false)
  const [bottomHeight, setBottomHeight] = useState(0)
  const styles = useDpadChromeStyles()
  /**
   * Every skip, the remote's keys and the plates alike, climbs one ladder: 10, then 20 and 30. A
   * seek while the video opens is not taken, so it shows no mark and starts no hold.
   */
  const { skipped, skipBy } = useSkipMark({ transport: isOpening ? null : transport })
  const held = useHeldSeek({ transport })
  // Paused or playing, the TV's controls go after the linger, so a paused picture clears.
  const { isVisible, isDrawn, opacity, show, hide } = useControlsLinger({
    canFade: transport !== null,
    isHeld: isPicking || held.hold !== null,
  })
  const offer = useUpNextOffer({ next, transport, credits })
  const introOffer = useIntroOffer({ intro, transport })
  const isIntroPrompting = !!introOffer?.isPrompting
  // On a card's buttons, as on the controls', left and right move the focus rather than seek.
  const holder = remoteHolderOf({ isVisible, isUpNextOffered: offer !== null, isIntroPrompting })

  /**
   * Back folds the chapters while they stand open, then clears the controls, for an unobstructed
   * picture, and only then leaves.
   * The navigator holds the pop (`usePreventRemove`), never `BackHandler`, which would take Menu
   * from tvOS's native stack. A picker's open list is its own to close, and anything but a pop
   * (the next episode's replace) goes straight through.
   */
  const [isLeaving, setLeaving] = useState(false)
  const chaptersButton: Focusable = useRef(null)
  usePreventRemove(isVisible && !isPicking && !isLeaving, ({ data, repeat }) => {
    if (Object.values(BACK_ACTIONS).every((back) => back !== data.action.type)) {
      setLeaving(true)
      repeat()
      return
    }
    if (spot === REMOTE_SPOTS.chapters) {
      setSpot(REMOTE_SPOTS.buttons)
      requestTVFocus(chaptersButton.current)
      return
    }
    hide()
  })

  // Where the focus lands as the controls next come up, set by the press that brings them.
  const [landing, setLanding] = useState<ControlsLanding>(CONTROLS_LANDINGS.play)
  const showFrom = (isSeek: boolean) => {
    if (holder === REMOTE_HOLDERS.catcher) setLanding(controlsLandingOf({ isSeek }))
    // Where the remote was as they went is not where it is as they come back, until the focus lands.
    if (!isVisible) setSpot(REMOTE_SPOTS.buttons)
    show()
  }

  useRemote((event) => {
    const canHold = !isOpening && canHoldAt({ holder, spot, isPicking })
    if (held.respond({ event, canHold })) {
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
      holder,
      spot,
      isPaused: transport.isPaused,
    })
    showFrom(way !== null)
    if (way !== null) skipBy(way)
    if (shouldTogglePlay) transport.onTogglePlay()
  })

  // A held key's film strip, once the server has made some of the video's frames.
  const strip = held.hold === null || film === null ? null : { ...film, hold: held.hold }
  const isStripShown = strip !== null

  // How far the bar reaches up from the bottom of the screen.
  const foot = bottomHeight + FRAME_EDGES.foot

  // How far the subtitles, raven's cues or the player's own, rise to stand clear of the controls.
  const lift = isVisible ? bottomHeight + TV_SIZES.space4 : 0
  // And over the time a held key runs along the line, while it does.
  const captionLift = held.hold === null ? lift : lift + READOUT_HEIGHT

  return (
    <View style={styles.root}>
      {surface !== null && (
        <Video
          {...surface}
          controls={false}
          paused={surface.paused || held.hold !== null}
          resizeMode="contain"
          style={StyleSheet.absoluteFill}
          subtitleStyle={liftedSubtitleStyleOf({
            style: surface.subtitleStyle,
            lift: captionLift,
            isUnseen: isStripShown,
          })}
        />
      )}
      {!isStripShown && <PictureCaptions cues={pictures} />}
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
          {isStripShown && <View pointerEvents="none" style={styles.stripScrim} />}
          {!isStripShown && <PlayerShade {...DPAD_SHADES} />}
          <Controls
            audio={audio}
            channels={channels}
            heading={heading}
            mode={mode}
            next={next}
            previous={previous}
            chaptersButton={chaptersButton}
            foot={foot}
            onBottomHeight={setBottomHeight}
            onPicking={setPicking}
            onSkip={skipBy}
            quality={quality}
            hasRemote={holder === REMOTE_HOLDERS.controls}
            landing={landing}
            spot={spot}
            onSpot={setSpot}
            subtitles={subtitles}
            transport={held.transport}
            isStripShown={isStripShown}
            hold={held.hold}
            chapters={chapters}
            intro={isIntroPrompting ? null : introOffer}
          />
        </Animated.View>
      )}
      {strip !== null && <FilmStrip {...strip} foot={foot} />}
      {skipped !== null && !isStripShown && <SkipMark key={skipped.count} step={skipped.step} />}
      {offer !== null && <UpNextCard lift={lift} offer={offer} />}
      {holder === REMOTE_HOLDERS.intro && introOffer !== null && (
        <IntroCard lift={lift} offer={introOffer} />
      )}
      {caption !== null && !isStripShown && (
        <View
          pointerEvents="none"
          style={[styles.captionSlot, { paddingBottom: TV_GUTTER + captionLift }]}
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
  hasFilmStrip: true,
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
  hasFilmStrip: true,
}
