import { type Hold, formatDuration, playedShareOf, remainingTimeOf } from '@raven/core'
import { Pressable, TVFocusGuideView, View } from 'react-native'

import { chapterMarksOf } from '@/layouts/chapterMarks'
import type { Focusable } from '@/layouts/PlayerButtons.dpad'
import { ChaptersStrip } from '@/layouts/PlayerChapters.dpad'
import { useDpadChromeStyles } from '@/layouts/PlayerChromeStyles.dpad'
import {
  type PlayerChromeProps,
  type Transport,
  scrubberAccessibilityOf,
} from '@/layouts/playerKit'
import { HoldReadout, HoldStretch } from '@/layouts/PlayerSeekMarks.dpad'
import { REMOTE_SPOTS, type RemoteSpot } from '@/layouts/remoteKeys'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { requestTVFocus } from '@/layouts/tvFocus'

type ScrubberProps = {
  view: Focusable
  // While a key is held its position is where the hold is, not where the video stands.
  transport: Transport
  // The held left or right running the playhead; null with none.
  hold: Hold | null
  // Whether the film strip over the line says the hold's speed and time, so the line does not.
  isStripShown: boolean
  // The file's chapters, notched along the line, the one playing a shade lighter than the rest.
  chapters: PlayerChromeProps['chapters']
  onScrubbing: (isScrubbing: boolean) => void
}

/**
 * Where the video is, as a line the remote stands on: while it has the focus, left and right
 * skip ten seconds (the chrome hears them) and a press plays or pauses. Up from Play reaches it,
 * and the controls come up on it after a seek, so the remote stays on it while it seeks. The line
 * thickens then and wears its thumb, with the time over it; at rest it is the line alone. A held
 * left or right rides the line with its speed and time over the thumb (`HoldReadout`), unless the
 * film strip says them. TalkBack reads it as the time of the length and skips by its own gesture.
 */
const Scrubber = ({
  view,
  transport,
  hold,
  isStripShown,
  chapters,
  onScrubbing,
}: ScrubberProps) => {
  const { position, onSeek, onTogglePlay } = transport
  const styles = useDpadChromeStyles()
  const duration = transport.duration ?? 0
  const share = playedShareOf({ at: position, duration })
  // A hold forward leaves the played line where it was; the stretch beyond it is the hold's.
  const played = playedShareOf({ at: Math.min(position, hold?.from ?? position), duration })
  const marks = chapterMarksOf({ chapters, duration, at: position })
  return (
    /**
     * Left and right are the scrubber's own: they seek, and a hold runs the playhead. Without the
     * trap the system moves the focus on the key going down, before the press reaches the player,
     * and left carried it off the line, so it never skipped back.
     */
    <TVFocusGuideView trapFocusLeft trapFocusRight>
      <Pressable
        ref={view}
        {...scrubberAccessibilityOf({ position, shown: position, duration, onSeek })}
        onBlur={() => onScrubbing(false)}
        onFocus={() => onScrubbing(true)}
        onPress={onTogglePlay}
        style={styles.scrubber}
      >
        {({ focused }) => (
          <>
            <View style={[styles.line, focused && styles.lineFocused]}>
              {marks.current !== null && <View style={[styles.chapterSpan, marks.current]} />}
              <View style={[styles.played, { width: played }]} />
              {hold !== null && <HoldStretch duration={duration} hold={hold} />}
              {marks.notches.map((notch) => (
                <View key={notch.key} style={[styles.chapterNotch, { left: notch.left }]} />
              ))}
            </View>
            {focused && (
              <View style={[styles.thumbSpot, { left: share }]}>
                {hold === null && (
                  <View style={styles.timeSlot}>
                    <View style={styles.timeTag}>
                      <Text
                        numberOfLines={1}
                        style={styles.timeTagText}
                        variant={TEXT_VARIANTS.display}
                      >
                        {formatDuration(position)}
                      </Text>
                    </View>
                  </View>
                )}
                <View style={styles.thumb} />
              </View>
            )}
          </>
        )}
      </Pressable>
      {hold !== null && !isStripShown && <HoldReadout duration={duration} hold={hold} />}
    </TVFocusGuideView>
  )
}

type TimelineProps = Omit<ScrubberProps, 'onScrubbing'> & {
  // Which of the controls the remote is on; the chapters stand open while it is on those.
  spot: RemoteSpot
  onSpot: (spot: RemoteSpot) => void
}

/**
 * The line with the time played before it and the time left after it, under the chapters while
 * they stand open. A chapter picked there is jumped to, and the remote goes to the line.
 */
export const Timeline = ({ spot, onSpot, ...scrubber }: TimelineProps) => {
  const { transport, chapters, view } = scrubber
  const { position, duration, onSeek } = transport
  const styles = useDpadChromeStyles()
  return (
    <>
      {chapters.length > 0 && spot === REMOTE_SPOTS.chapters && (
        <ChaptersStrip
          chapters={chapters}
          onChoose={(start) => {
            onSeek(start)
            onSpot(REMOTE_SPOTS.line)
            requestTVFocus(view.current)
          }}
          position={position}
        />
      )}
      <View style={styles.timeline}>
        <Text style={styles.time} variant={TEXT_VARIANTS.display}>
          {formatDuration(position)}
        </Text>
        <View style={styles.scrubberSlot}>
          <Scrubber
            {...scrubber}
            onScrubbing={(isScrubbing) =>
              onSpot(isScrubbing ? REMOTE_SPOTS.line : REMOTE_SPOTS.buttons)
            }
          />
        </View>
        <Text style={styles.time} variant={TEXT_VARIANTS.display}>
          {remainingTimeOf({ position, length: duration ?? 0 })}
        </Text>
      </View>
    </>
  )
}
