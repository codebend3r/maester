import { type SkipStep } from '@raven/core'
import { usePlayerPrefs } from '@raven/ui/headless'
import { useState } from 'react'
import { Animated, Pressable, StatusBar, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Video from 'react-native-video'

import { LoadingMark } from '@/layouts/LoadingMark'
import { CaptionText } from '@/layouts/PlayerCaption'
import { useIntroOffer } from '@/layouts/introOffer'
import { PictureCaptions } from '@/layouts/PlayerPictureCaption'
import { HoldMark, SkipMark, TapAreaFlash } from '@/layouts/PlayerMark.touch'
import { PLAYER_COPY, type PlayerChromeKit, type PlayerChromeProps } from '@/layouts/playerKit'
import { Text } from '@/layouts/Text'
import { useControlsLinger } from '@/layouts/useControlsLinger'
import { useSkipMark } from '@/layouts/useSkipLadder'
import { heldPlaybackOf, useSurfaceGestures } from '@/layouts/useSurfaceGestures'
import { usePlayerKeys } from '@/player/usePlayerKeys'
import { SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import {
  ICON_SIZES,
  chromeLayoutOf,
  useTouchChromeStyles,
} from '@/layouts/PlayerChromeStyles.touch'
import { Corner, IconButton, TransportControls, PlayerLogo } from '@/layouts/PlayerParts.touch'

/**
 * Raven's controls over the video under the thumb, the web player's, in icons: Back at the top
 * left with what is playing beside it, the time of day, the picture's chips and how the video plays
 * at the top right as the TV's, and along the bottom the time and the line to drag along, then the transport and the
 * glass icons for subtitles, audio, quality and Picture in Picture, all inside the safe area
 * while the video fills the screen. They fade once the video has played untouched for the
 * viewer's linger, and a tap brings them back; what is playing fades with them. A double tap on
 * the picture's right half skips forward and on its left half back, and a finger held there
 * plays on at twice the speed or runs back at it. Every skip, a button's, a key's or a tap's,
 * climbs one ladder: 10 seconds, then 20 and 30 when they come quickly. A hardware
 * keyboard drives it as it drives the web's player, each key bringing the controls back as a tap
 * does. Inside a file's intro Skip intro stands over the time, holding the controls up for the
 * intro's first seconds, as the web player's does. The video plays in Picture in Picture when the app is left, and on AirPlay; the silent
 * switch never mutes it, and leaving the app without Picture in Picture pauses it.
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
  transport,
  audio,
  subtitles,
  quality,
  next,
  previous,
  mode,
  intro,
  onBack,
}: PlayerChromeProps) => {
  const insets = useSafeAreaInsets()
  const volume = usePlayerPrefs((prefs) => prefs.volume)
  const isMuted = usePlayerPrefs((prefs) => prefs.muted)
  const styles = useTouchChromeStyles()
  const isPlaying = transport !== null && !transport.isPaused
  const introOffer = useIntroOffer({ intro, transport })
  // The intro's first seconds and Undo hold the controls up, so Skip intro is seen, as on the web.
  const { isVisible, opacity, stir, show } = useControlsLinger({
    canFade: isPlaying,
    isHeld: !!introOffer?.isPrompting,
  })
  // How tall the controls along the foot stand, measured, so the subtitles clear whatever they hold.
  const [footHeight, setFootHeight] = useState(0)
  const { width, height } = useWindowDimensions()
  const layout = chromeLayoutOf({ width, height })
  const { skipped, skipBy } = useSkipMark({ transport })
  // The last double tap's side, counted so the same side twice washes afresh.
  const [tapped, setTapped] = useState<{ side: SkipStep['direction']; count: number } | null>(null)
  const gestures = useSurfaceGestures({
    transport,
    width,
    onSkip: (direction) => {
      skipBy(direction)
      setTapped((was) => ({ side: direction, count: (was?.count ?? 0) + 1 }))
    },
    // A tap anywhere on the picture plays or pauses, as the bar's button does, and brings the controls up.
    onTap: () => {
      transport?.onTogglePlay()
      show()
    },
  })
  usePlayerKeys({ transport, subtitles, onBack, onSkip: skipBy, onPress: show })
  const sides = {
    paddingTop: insets.top + SIZES.space2,
    paddingBottom: insets.bottom + SIZES.space2,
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
      <Pressable
        {...gestures.surfaceProps}
        accessibilityLabel={isPlaying ? PLAYER_COPY.pausePicture : PLAYER_COPY.playPicture}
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
        onTouchStart={stir}
        pointerEvents={isVisible ? 'box-none' : 'none'}
        style={[StyleSheet.absoluteFill, { opacity }]}
      >
        <View pointerEvents="none" style={styles.scrim} />
        <View pointerEvents="box-none" style={[styles.frame, sides]}>
          <View pointerEvents="box-none" style={styles.top}>
            <IconButton
              icon={APP_ICONS.back}
              isGlass
              label={PLAYER_COPY.leave}
              onPress={onBack}
              size={ICON_SIZES.pill}
            />
            <View
              pointerEvents="none"
              style={[styles.logoSlot, layout.isCornerAtFoot && styles.rowLogoSlot]}
            >
              <PlayerLogo
                heading={heading}
                lines={layout.titleLines}
                maxWidth={layout.titleWidthOf(width)}
                title={title}
              />
            </View>
            {!layout.isCornerAtFoot && (
              <View pointerEvents="none" style={styles.cornerSlot}>
                <Corner heading={heading} isSmall={false} mode={mode} />
              </View>
            )}
          </View>
          <View
            onLayout={({ nativeEvent }) => setFootHeight(nativeEvent.layout.height)}
            pointerEvents="box-none"
            style={styles.foot}
          >
            {gestures.transport !== null && (
              <TransportControls
                audio={audio}
                intro={introOffer}
                isShown={isVisible}
                next={next}
                onSkip={skipBy}
                previous={previous}
                quality={quality}
                subtitles={subtitles}
                transport={gestures.transport}
              />
            )}
            {layout.isCornerAtFoot && (
              <View pointerEvents="none" style={styles.footCorner}>
                <Corner heading={heading} isSmall mode={mode} />
              </View>
            )}
          </View>
        </View>
      </Animated.View>
      {tapped !== null && <TapAreaFlash key={tapped.count} side={tapped.side} />}
      {skipped !== null && gestures.held === null && (
        <SkipMark key={skipped.count} sides={sides} step={skipped.step} />
      )}
      {gestures.held !== null && <HoldMark side={gestures.held} sides={sides} />}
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
}
