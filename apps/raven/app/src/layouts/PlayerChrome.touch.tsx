import { usePlayerPrefs } from '@raven/ui/headless'
import { useRef, useState } from 'react'
import { Animated, Pressable, StatusBar, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Video from 'react-native-video'

import { useIntroOffer } from '@/layouts/introOffer'
import { LoadingMark } from '@/layouts/LoadingMark'
import { TransportControls } from '@/layouts/PlayerBar.touch'
import { BUTTON_FACES, IconButton } from '@/layouts/PlayerButtons.touch'
import { CaptionText } from '@/layouts/PlayerCaption'
import {
  ICON_SIZES,
  UPRIGHT_SHADES,
  chromeLayoutOf,
  useTouchChromeStyles,
} from '@/layouts/PlayerChromeStyles.touch'
import { PictureMarks, PlayStateMark, type ShownTap } from '@/layouts/PlayerMark.touch'
import { Corner, PlayerLogo } from '@/layouts/PlayerParts.touch'
import { PictureCaptions } from '@/layouts/PlayerPictureCaption'
import { PLAYER_COPY, type PlayerChromeKit, type PlayerChromeProps } from '@/layouts/playerKit'
import { PlayerShade } from '@/layouts/PlayerShade'
import { pictureFrameOf } from '@/layouts/pictureFrame'
import { Text } from '@/layouts/Text'
import { useControlsLinger } from '@/layouts/useControlsLinger'
import { useSkipMark } from '@/layouts/useSkipMark'
import { heldPlaybackOf, useSurfaceGestures } from '@/layouts/useSurfaceGestures'
import { usePlayerKeys } from '@/player/usePlayerKeys'
import { SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'

// What a test finds the picture's place by.
export const PICTURE_FRAME_TEST_ID = 'picture-frame'

type PictureLabelOfProps = { isVisible: boolean; isPlaying: boolean }

// What a tap on the picture is called aloud: it shows the controls, and plays or pauses once they are up.
const pictureLabelOf = ({ isVisible, isPlaying }: PictureLabelOfProps): string => {
  if (!isVisible) return PLAYER_COPY.showControls
  return isPlaying ? PLAYER_COPY.pausePicture : PLAYER_COPY.playPicture
}

/**
 * Raven's controls over the video under the thumb, the web player's, in icons: Back at the top
 * left with what is playing beside it, the time of day, the picture's chips and how the video
 * plays at the top right as the TV's, and along the bottom the time and the line to drag along,
 * then the transport and the glass icons for subtitles, audio, quality and Repeat,
 * all inside the safe area while the video fills the screen. They fade once left untouched for
 * the viewer's linger, whether the video plays, stands paused or has ended, as the TV's do, and a
 * tap brings them back and does nothing else; while they are up a tap on the picture plays or
 * pauses, as Plex's player does. What is playing fades with them, and so, held sideways, does the
 * play state's mark in the middle of the picture: the pause icon while the video plays, the play
 * icon while it is paused, as the bar's button shows, never over a video being watched. Held
 * upright, as a vertical video is, the picture starts under the island and stays clear between
 * two shades, and the bar's own Play is solid in its place. A double tap on the picture's right
 * half skips forward and on its left half back, never pausing, and a finger held there plays on
 * at twice the speed or runs back at it, whether the controls are up or not, clearing them at
 * once if they are and washing that half. Every skip, a button's, a key's or a tap's, climbs one
 * ladder: 10 seconds, then 20 and 30 when they come quickly. A hardware keyboard drives it as it
 * drives the web's player, each key bringing the controls back as a tap does. Inside a file's
 * intro Skip intro stands over the time, holding the controls up for the intro's first seconds, as
 * the web player's does. The video plays in Picture in Picture when the app is left, and on
 * AirPlay; the silent switch never mutes it, and leaving the app without Picture in Picture pauses
 * it.
 */
const PlayerChrome = ({
  title,
  heading,
  surface,
  notice,
  isOpening,
  caption,
  captionStyle,
  pictures,
  pictureSize,
  transport,
  audio,
  subtitles,
  quality,
  next,
  previous,
  repeat,
  mode,
  channels,
  intro,
  onBack,
}: PlayerChromeProps) => {
  const insets = useSafeAreaInsets()
  const volume = usePlayerPrefs((prefs) => prefs.volume)
  const isMuted = usePlayerPrefs((prefs) => prefs.muted)
  const styles = useTouchChromeStyles()
  const isPlaying = transport !== null && !transport.isPaused
  const introOffer = useIntroOffer({ intro, transport })
  /**
   * The intro's first seconds and Undo hold the controls up, so Skip intro is seen, as on the
   * web, but only while it plays: paused there, the intro's seconds never pass, and the controls
   * would never go. So does a finger on them, which may drag along the line for longer than the linger.
   */
  const [isTouched, setTouched] = useState(false)
  const { isVisible, opacity, stir, show, clear, uncover } = useControlsLinger({
    canFade: transport !== null,
    isHeld: isTouched || (isPlaying && !!introOffer?.isPrompting),
  })
  const lift = () => {
    setTouched(false)
    stir()
  }
  // How tall the controls along the foot stand, measured, so the subtitles clear whatever they hold.
  const [footHeight, setFootHeight] = useState(0)
  const { width, height } = useWindowDimensions()
  const { isUpright, titleWidth } = chromeLayoutOf({ width, height })
  const pictureFrame = pictureFrameOf({ window: { width, height }, insets, size: pictureSize })
  // A seek while the video opens is not taken, so it shows no mark.
  const { skipped, skipBy } = useSkipMark({ transport: isOpening ? null : transport })
  const [tapped, setTapped] = useState<ShownTap | null>(null)
  // Whether the controls were up as the last tap landed: only then does it play or pause.
  const hasTapMetControls = useRef(false)
  const gestures = useSurfaceGestures({
    transport,
    width,
    onSkip: (direction) => {
      skipBy(direction)
      stir()
      setTapped((was) => ({ side: direction, count: (was?.count ?? 0) + 1 }))
    },
    /**
     * Plex's rule: a tap with the controls away only brings them up, and they go again by
     * themselves; a tap with them up plays or pauses, once it is sure no double tap follows.
     */
    onTap: () => {
      hasTapMetControls.current = isVisible
      show()
    },
    onLone: () => {
      if (!hasTapMetControls.current) return
      transport?.onTogglePlay()
      show()
    },
    onHold: clear,
    onRelease: uncover,
  })
  usePlayerKeys({ transport, subtitles, repeat, onBack, onSkip: skipBy, onPress: show })
  const sides = {
    paddingTop: insets.top + SIZES.space2,
    paddingBottom: isUpright ? Math.max(insets.bottom, SIZES.space3) : insets.bottom + SIZES.space2,
    paddingLeft: Math.max(insets.left, SIZES.space4),
    paddingRight: Math.max(insets.right, SIZES.space4),
  }
  /**
   * The subtitles stand over the controls while they show, the time and the line to drag along
   * included, and come down to the foot of the screen once they have gone.
   */
  const captionSides = {
    ...sides,
    paddingBottom: sides.paddingBottom + (isVisible ? footHeight + SIZES.space2 : 0),
  }
  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" hidden={!isVisible} />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, pictureFrame]}
        testID={PICTURE_FRAME_TEST_ID}
      >
        {surface !== null && (
          <Video
            {...surface}
            allowsExternalPlayback
            controls={false}
            enterPictureInPictureOnLeave
            ignoreSilentSwitch="ignore"
            muted={isMuted}
            {...heldPlaybackOf({ surface, held: gestures.held })}
            playInBackground={false}
            resizeMode="contain"
            style={StyleSheet.absoluteFill}
            volume={volume}
          />
        )}
        <PictureCaptions cues={pictures} />
      </View>
      <Pressable
        {...gestures.surfaceProps}
        accessibilityLabel={pictureLabelOf({ isVisible, isPlaying })}
        accessibilityRole="button"
        style={StyleSheet.absoluteFill}
      />
      {isOpening && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <LoadingMark
            gap={SIZES.space4}
            isOverPicture
            label={PLAYER_COPY.opening}
            markWidth={SIZES.space6 * 2}
          />
        </View>
      )}
      {notice !== null && (
        <View pointerEvents="none" style={[styles.noticeSlot, sides]}>
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {notice}
          </Text>
        </View>
      )}
      <Animated.View
        accessibilityElementsHidden={!isVisible}
        importantForAccessibility={isVisible ? 'auto' : 'no-hide-descendants'}
        onTouchCancel={lift}
        onTouchEnd={lift}
        onTouchStart={() => setTouched(true)}
        pointerEvents={isVisible ? 'box-none' : 'none'}
        style={[StyleSheet.absoluteFill, { opacity }]}
      >
        {isUpright && <PlayerShade {...UPRIGHT_SHADES} />}
        {!isUpright && <View pointerEvents="none" style={styles.scrim} />}
        {!isUpright && transport !== null && !isOpening && <PlayStateMark isPlaying={isPlaying} />}
        <View pointerEvents="box-none" style={[styles.frame, sides]}>
          <View pointerEvents="box-none" style={styles.top}>
            <IconButton
              icon={APP_ICONS.back}
              face={BUTTON_FACES.glass}
              label={PLAYER_COPY.leave}
              onPress={onBack}
              size={ICON_SIZES.pill}
            />
            <View pointerEvents="none" style={styles.logoSlot}>
              <PlayerLogo heading={heading} maxWidth={titleWidth} title={title} />
            </View>
            <View pointerEvents="none" style={styles.cornerSlot}>
              <Corner channels={channels} heading={heading} isSmall={isUpright} mode={mode} />
            </View>
          </View>
          <View
            onLayout={({ nativeEvent }) => setFootHeight(nativeEvent.layout.height)}
            pointerEvents="box-none"
            style={styles.foot}
          >
            {transport !== null && (
              <TransportControls
                audio={audio}
                intro={introOffer}
                isShown={isVisible}
                isUpright={isUpright}
                next={next}
                onSkip={skipBy}
                previous={previous}
                quality={quality}
                repeat={repeat}
                room={width - sides.paddingLeft - sides.paddingRight}
                subtitles={subtitles}
                transport={transport}
              />
            )}
          </View>
        </View>
      </Animated.View>
      <PictureMarks
        held={gestures.held}
        position={transport?.position ?? null}
        said={repeat?.said ?? null}
        sides={sides}
        skipped={skipped}
        tapped={tapped}
      />
      {caption !== null && (
        <View pointerEvents="none" style={[styles.captionSlot, captionSides]}>
          <CaptionText caption={caption} look={captionStyle} />
        </View>
      )}
    </View>
  )
}

// The player under the thumb, on iPhones and iPads.
export const touchPlayerChrome: PlayerChromeKit = {
  PlayerChrome,
  shouldDrawCaptions: true,
  canDrawPictureSubtitles: false,
  hasFilmStrip: false,
}
