import { formatDuration, holdSpanOf, playedShareOf, skipLabelOf } from '@raven/core'
import type { ComponentType } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { VEGA_COPY } from '@/copy'
import { FilmStrip } from '@/components/FilmStrip'
import { SEEK_MARKS, type SeekShown } from '@/player/remoteSeek'
import type { Film } from '@/queries/queries'
import { COLOURS, DISPLAY_FONT, FONT_SIZES, RADII, SEEK_LINE, SPACE } from '@/theme/tokens'

// The skip's seconds or the hold's speed, "+10" or "4×", and the same in words for the screen reader.
type SeekWords = { figure: string; said: string; isBack: boolean }

const seekWordsOf = (mark: SeekShown['mark']): SeekWords | null => {
  switch (mark.kind) {
    case SEEK_MARKS.skip: {
      const { direction, seconds } = mark.step
      return {
        figure: skipLabelOf(mark.step),
        said: VEGA_COPY.seek.skipped({ isBack: direction < 0, seconds }),
        isBack: direction < 0,
      }
    }
    case SEEK_MARKS.hold: {
      const { direction, rate } = mark.hold
      return {
        figure: VEGA_COPY.seek.rate(rate),
        said: VEGA_COPY.seek.held({ isBack: direction < 0, rate }),
        isBack: direction < 0,
      }
    }
    // Playing and pausing move nothing, so the foot has no words for them but the time.
    case SEEK_MARKS.still:
      return null
    default: {
      const unknown: never = mark
      return unknown
    }
  }
}

// An arrowhead's half height and its length.
const ARROW = { half: 12, length: 18 } as const

type SeekArrowsProps = { isBack: boolean }

// Two arrowheads pointing the way it goes, as the other TVs' icon does. Vega's app has no icons, so borders draw them.
const SeekArrows = ({ isBack }: SeekArrowsProps) => {
  const look = isBack ? styles.arrowBack : styles.arrowForward
  return (
    <View style={styles.arrows}>
      <View style={[styles.arrow, look]} />
      <View style={[styles.arrow, look]} />
    </View>
  )
}

// How far or how fast, on a plate of its own and said aloud as it changes.
const SeekChip = ({ figure, said, isBack }: SeekWords) => (
  <View accessibilityLabel={said} accessibilityLiveRegion="polite" accessible style={styles.chip}>
    <SeekArrows isBack={isBack} />
    <Text style={styles.figure}>{figure}</Text>
  </View>
)

// Where a seek runs from and to, in seconds.
type FootSpot = Pick<SeekShown, 'from' | 'at'>

type SeekViewProps = FootSpot & {
  // Null while nothing seeks.
  words: SeekWords | null
  film: Film | null
}

// How far or how fast over the line, beside the time the video goes to; the time alone while nothing seeks.
const SeekWordsRow = ({ words, at }: SeekViewProps) => (
  <View style={styles.words}>
    {words !== null && <SeekChip {...words} />}
    <Text style={styles.time}>{formatDuration(at)}</Text>
  </View>
)

// The video's own frames as a held key runs along them, over the time, the speed and how far it has gone.
const StripStage = ({ words, from, at, film }: SeekViewProps) => (
  <View style={styles.stage}>
    {film !== null && <FilmStrip at={at} film={film} />}
    <View style={styles.words}>
      <Text style={styles.time}>{formatDuration(at)}</Text>
      {words !== null && <SeekChip {...words} />}
      <Text style={styles.length}>{holdSpanOf({ from, at })}</Text>
    </View>
  </View>
)

// The words alone over the line, or the film strip over the whole picture.
const SEEK_LOOKS = { words: 'words', strip: 'strip' } as const

type SeekLook = (typeof SEEK_LOOKS)[keyof typeof SEEK_LOOKS]

const SEEK_VIEWS = {
  [SEEK_LOOKS.words]: SeekWordsRow,
  [SEEK_LOOKS.strip]: StripStage,
} as const satisfies Record<SeekLook, ComponentType<SeekViewProps>>

type FootSpotOfProps = Pick<SeekOverlayProps, 'shown' | 'now'>

// Where the foot's line runs from and to: a seek's own, or where the video now is once nothing seeks.
const footSpotOf = ({ shown, now }: FootSpotOfProps): FootSpot =>
  shown.mark.kind === SEEK_MARKS.still ? { from: now, at: now } : shown

type SeekOverlayProps = {
  shown: SeekShown
  // Where the video is as this is drawn, in seconds.
  now: number
  // The video's frames for a held key's strip; null while the server has made none.
  film: Film | null
}

/**
 * The foot of the picture while the remote seeks, and for a while after each press: how far or
 * how fast, the time the video goes to, and the line, with the stretch just crossed paler than
 * what was played. A held key shows the video's own frames over it once the server has made some.
 */
export const SeekOverlay = ({ shown, now, film }: SeekOverlayProps) => {
  const { mark, duration } = shown
  const { from, at } = footSpotOf({ shown, now })
  const look = mark.kind === SEEK_MARKS.hold && film !== null ? SEEK_LOOKS.strip : SEEK_LOOKS.words
  const SeekView = SEEK_VIEWS[look]
  return (
    <View pointerEvents="none" style={[styles.panel, look === SEEK_LOOKS.strip && styles.whole]}>
      <SeekView at={at} film={film} from={from} words={seekWordsOf(mark)} />
      <View style={styles.row}>
        <View style={styles.line}>
          <View
            style={[styles.played, { width: playedShareOf({ at: Math.min(from, at), duration }) }]}
          />
          <View
            style={[
              styles.crossed,
              { width: playedShareOf({ at: Math.abs(at - from), duration }) },
            ]}
          />
        </View>
        <Text style={styles.length}>{formatDuration(duration)}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: SPACE.medium,
    paddingVertical: SPACE.large,
    paddingHorizontal: SPACE.edge,
    backgroundColor: COLOURS.scrim,
  },
  // Under the strip the whole picture is dimmed.
  whole: { top: 0 },
  // The strip and its words, in the middle of the room over the line.
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.medium },
  words: { flexDirection: 'row', alignItems: 'center', gap: SPACE.medium },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.small,
    paddingVertical: SPACE.small,
    paddingHorizontal: SPACE.medium,
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.pictureGlass,
  },
  figure: { color: COLOURS.onPicture, fontSize: FONT_SIZES.title, fontWeight: '600' },
  arrows: { flexDirection: 'row' },
  arrow: {
    width: 0,
    height: 0,
    borderTopWidth: ARROW.half,
    borderBottomWidth: ARROW.half,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  arrowBack: { borderRightWidth: ARROW.length, borderRightColor: COLOURS.onPicture },
  arrowForward: { borderLeftWidth: ARROW.length, borderLeftColor: COLOURS.onPicture },
  time: {
    fontFamily: DISPLAY_FONT,
    color: COLOURS.onPicture,
    fontSize: FONT_SIZES.hero,
    fontVariant: ['tabular-nums'],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.medium },
  line: {
    flex: 1,
    flexDirection: 'row',
    height: SEEK_LINE,
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.track,
    overflow: 'hidden',
  },
  played: { backgroundColor: COLOURS.leafBright },
  crossed: { backgroundColor: COLOURS.leafBright, opacity: 0.5 },
  length: {
    fontFamily: DISPLAY_FONT,
    color: COLOURS.onPicture,
    fontSize: FONT_SIZES.body,
    fontVariant: ['tabular-nums'],
  },
})
