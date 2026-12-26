import { type Hold, type SkipStep, formatDuration } from '@raven/core'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import type { IntroOffer } from '@/layouts/introOffer'
import { ChaptersBand } from '@/layouts/PlayerChapters.dpad'
import { useDpadChromeStyles } from '@/layouts/PlayerChromeStyles.dpad'
import { Corner, type Focusable, Heading, Scrubber, TrackButton } from '@/layouts/PlayerParts.dpad'
import {
  PLAYER_COPY,
  type PlayerChromeProps,
  SKIP_DIRECTIONS,
  SKIP_ICONS,
  SKIP_SECONDS,
} from '@/layouts/playerKit'
import {
  CONTROLS_LANDINGS,
  type ControlsLanding,
  REMOTE_SPOTS,
  type RemoteSpot,
} from '@/layouts/remoteKeys'
import { Text } from '@/layouts/Text'
import { type PlateView, PlateButton } from '@/layouts/tvControls'
import { requestTVFocus } from '@/layouts/tvFocus'
import { APP_ICONS } from '@/theme/icons'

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
  // The held left or right running the playhead; null with none.
  hold: Hold | null
  // Whether the film strip stands over the line, when the line alone shows with it.
  isStripShown: boolean
  // A skip either way, by the chrome's one ladder.
  onSkip: (direction: SkipStep['direction']) => void
  // Which of them the remote is on; the chapters stand open while it is on those.
  spot: RemoteSpot
  onSpot: (spot: RemoteSpot) => void
  onPicking: (isPicking: boolean) => void
  onBottomHeight: (height: number) => void
}

type TransportButtonsProps = Pick<
  ControlsProps,
  'transport' | 'previous' | 'next' | 'intro' | 'onSkip'
> & {
  play: PlateView
  // Whether the controls come up on Play or Pause, rather than on the line after a seek.
  isPlayPreferred: boolean
}

// What drives the video, Play or Pause in the middle, then the next one and Skip intro while there are any.
const TransportButtons = ({
  transport,
  previous,
  next,
  intro,
  onSkip,
  play,
  isPlayPreferred,
}: TransportButtonsProps) => {
  // On the player's first appearance the screen is still sliding in, when only the preferred focus takes.
  const [isOpening, setOpening] = useState(true)
  return (
    <>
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
            isPreferred={isOpening && isPlayPreferred}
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
        <PlateButton isOverPicture label={intro.label} onPress={intro.onPress} text={intro.label} />
      )}
    </>
  )
}

type TrackButtonsProps = Pick<ControlsProps, 'audio' | 'subtitles' | 'quality' | 'onPicking'>

// The pickers the video has anything to offer in.
const TrackButtons = ({ audio, subtitles, quality, onPicking }: TrackButtonsProps) => (
  <>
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
  </>
)

/**
 * The controls over the video, dark in every theme as the web's: Back at the top left, then the
 * title; along the bottom the time and the line, under it the transport centred in a row of its
 * own (back to the start, skip back, Play or Pause half again as large in the middle, skip
 * forward, the next episode or film), and under that the audio, subtitle and quality pickers,
 * centred and named, with the lists they open. Play or Pause takes the remote's focus as they
 * appear, and until it has had it, unless a seek brought them, when the line does; Up from Play
 * reaches the line, where left and right skip, and Down the pickers, then the chapters, which open
 * as the remote reaches their strip and fold as it goes back up. Each row is a band, and Back is a
 * band of its own, so Up from anywhere below reaches it.
 */
export const Controls = ({
  heading,
  transport,
  hold,
  isStripShown,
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
  spot,
  onSpot,
  onPicking,
  onBottomHeight,
  onSkip,
  hasRemote,
  landing,
}: ControlsProps) => {
  const scrubber: Focusable = useRef(null)
  const play: PlateView = useRef(null)
  const styles = useDpadChromeStyles()
  const givingWay = isStripShown && styles.unseen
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
  // A hold begun on a button takes the remote to the line, which keeps left and right to itself.
  const isHolding = hold !== null
  useEffect(() => {
    if (isHolding) requestTVFocus(scrubber.current)
  }, [isHolding])
  return (
    <View style={styles.frame}>
      <View style={[styles.top, givingWay]}>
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
          <View style={styles.timeline}>
            <Text style={styles.time}>{formatDuration(transport.position)}</Text>
            <View style={styles.scrubberSlot}>
              <Scrubber
                chapters={chapters}
                isStripShown={isStripShown}
                hold={hold}
                onScrubbing={(isScrubbing) =>
                  onSpot(isScrubbing ? REMOTE_SPOTS.line : REMOTE_SPOTS.buttons)
                }
                transport={transport}
                view={scrubber}
              />
            </View>
            <Text style={styles.time}>{formatDuration(transport.duration)}</Text>
          </View>
        )}
        <FocusBand>
          <View onFocus={() => onSpot(REMOTE_SPOTS.buttons)} style={[styles.buttons, givingWay]}>
            <TransportButtons
              intro={intro}
              isPlayPreferred={landing === CONTROLS_LANDINGS.play}
              next={next}
              onSkip={onSkip}
              play={play}
              previous={previous}
              transport={transport}
            />
          </View>
        </FocusBand>
        <FocusBand>
          <View onFocus={() => onSpot(REMOTE_SPOTS.buttons)} style={[styles.buttons, givingWay]}>
            <TrackButtons
              audio={audio}
              onPicking={onPicking}
              quality={quality}
              subtitles={subtitles}
            />
          </View>
        </FocusBand>
        {transport !== null && chapters.length > 0 && (
          <View style={givingWay}>
            <ChaptersBand
              chapters={chapters}
              isOpen={spot === REMOTE_SPOTS.chapters}
              onChoose={(start) => {
                transport.onSeek(start)
                onSpot(REMOTE_SPOTS.line)
                requestTVFocus(scrubber.current)
              }}
              onOpen={() => onSpot(REMOTE_SPOTS.chapters)}
              position={transport.position}
            />
          </View>
        )}
      </View>
    </View>
  )
}
