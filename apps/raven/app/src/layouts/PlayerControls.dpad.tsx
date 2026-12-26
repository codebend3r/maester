import type { Hold } from '@raven/core'
import { useEffect, useRef } from 'react'
import { View } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import type { IntroOffer } from '@/layouts/introOffer'
import { SettingButtons, type SkipBy, TransportButtons } from '@/layouts/PlayerBar.dpad'
import type { Focusable } from '@/layouts/PlayerButtons.dpad'
import { useDpadChromeStyles } from '@/layouts/PlayerChromeStyles.dpad'
import { Corner, HeadingArt, Naming } from '@/layouts/PlayerParts.dpad'
import { Timeline } from '@/layouts/PlayerTimeline.dpad'
import type { PlayerChromeProps } from '@/layouts/playerKit'
import {
  CONTROLS_LANDINGS,
  type ControlsLanding,
  REMOTE_SPOTS,
  type RemoteSpot,
} from '@/layouts/remoteKeys'
import { requestTVFocus } from '@/layouts/tvFocus'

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
  onSkip: SkipBy
  // Which of them the remote is on; the chapters stand open while it is on those.
  spot: RemoteSpot
  onSpot: (spot: RemoteSpot) => void
  onPicking: (isPicking: boolean) => void
  // The chapters' button, which Back gives the remote to as it folds them.
  chaptersButton: Focusable
  // How far the bar reaches up from the bottom of the screen.
  foot: number
  onBottomHeight: (height: number) => void
}

/**
 * The controls over the video, dark in every theme as the web's, in one bar along the bottom so
 * the picture stays clear: the line, with the time played before it and the time left after it,
 * and under it one row of what plays at the left, the transport in the middle of the screen (back
 * to the start, skip back, Play or Pause, skip forward, the next episode or film) and the settings
 * at the right, each saying what is picked now, with the lists they open just over the bar. The
 * title art stands at the top left and the clock's corner at the top right.
 *
 * Play or Pause takes the remote's focus as they appear, and until it has had it, unless a seek
 * brought them, when the line does. Left and right move along the row, Up from it reaches the
 * line, where they skip, and the chapters' button opens a strip of them over the line, which
 * folds as the remote leaves it. There is no Back here: the remote has one.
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
  chaptersButton,
  foot,
  spot,
  onSpot,
  onPicking,
  onBottomHeight,
  onSkip,
  hasRemote,
  landing,
}: ControlsProps) => {
  const scrubber: Focusable = useRef(null)
  const play: Focusable = useRef(null)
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
        <HeadingArt heading={heading} />
        <Corner channels={channels} heading={heading} mode={mode} transport={transport} />
      </View>
      <View
        onLayout={({ nativeEvent }) => onBottomHeight(nativeEvent.layout.height)}
        style={styles.bottom}
      >
        {transport !== null && (
          <Timeline
            chapters={chapters}
            hold={hold}
            isStripShown={isStripShown}
            onSpot={onSpot}
            spot={spot}
            transport={transport}
            view={scrubber}
          />
        )}
        <FocusBand>
          <View onFocus={() => onSpot(REMOTE_SPOTS.buttons)} style={[styles.bar, givingWay]}>
            <Naming heading={heading} />
            <TransportButtons
              isPlayPreferred={landing === CONTROLS_LANDINGS.play}
              next={next}
              onSkip={onSkip}
              play={play}
              previous={previous}
              transport={transport}
            />
            <SettingButtons
              chapters={chapters}
              chaptersButton={chaptersButton}
              foot={foot}
              intro={intro}
              onOpenChapters={() => onSpot(REMOTE_SPOTS.chapters)}
              onPicking={onPicking}
              pickers={{ audio, subtitles, quality }}
              transport={transport}
            />
          </View>
        </FocusBand>
      </View>
    </View>
  )
}
