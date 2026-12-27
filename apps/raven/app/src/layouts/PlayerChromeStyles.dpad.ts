import { StyleSheet } from 'react-native'

import { ROUND_SIZE } from '@/layouts/PlayerButtons.dpad'
import type { PlayerShades } from '@/layouts/PlayerShade'
import { LINE_RATIO } from '@/layouts/textHeights'
import { CHIP_COLOURS } from '@/theme/appTheme'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles } from '@/theme/useTheme'

/**
 * The d-pad chrome's styles, dark in every theme as the web player's, at the TV's scale. Its
 * lengths are its own, drawn for a 1920 point screen and smaller than the pages': everything here
 * lies over a film, so it is as large as it needs to be read from the sofa and no larger.
 */

// How far the controls keep from the screen's edges.
export const FRAME_EDGES = { side: tvSize(56), top: tvSize(40), foot: tvSize(36) } as const

// The dark behind the title art and the corner, and behind the bar.
export const DPAD_SHADES = {
  top: {
    height: tvSize(200),
    stops: [
      { offset: 0, opacity: 0.8 },
      { offset: 0.45, opacity: 0.6 },
      { offset: 1, opacity: 0 },
    ],
  },
  foot: {
    height: tvSize(300),
    stops: [
      { offset: 0, opacity: 0 },
      { offset: 0.5, opacity: 0.55 },
      { offset: 1, opacity: 0.9 },
    ],
  },
} as const satisfies PlayerShades

// How dark the ground is laid over the whole picture under a held key's film strip, so its frames stand out.
const STRIP_SCRIM_OPACITY = 0.62

// The thumb on the line, drawn only while the remote is on it.
const THUMB = tvSize(20)

// Wide enough for the longest time, "10:00:00", centred over the thumb.
const TIME_SLOT = tvSize(140)

// How tall the line's row stands, which the remote lands on, whatever the line draws.
const LINE_ROW = tvSize(32)

// How wide the cut in the line is where a chapter begins: a hairline, two points on a 1920 point screen.
const CHAPTER_NOTCH = tvSize(2)

// How much the chapter playing lightens the track under it: enough to see, never to compete with the played line.
const CHAPTER_SPAN_OPACITY = 0.22

// How tall a show's title art stands over the video; its width follows the art's own shape.
export const LOGO_HEIGHT = tvSize(56)

// The widest the title art or the show's name in its place runs.
export const LOGO_WIDTH = tvSize(640)

// How far apart the row's three parts stand, and the settings among themselves.
const BAR_GAP = TV_SIZES.space5

const TEXT_SIZES = {
  // The name of what plays, and the time of day.
  name: tvSize(24),
  // The times either side of the line.
  time: tvSize(19),
  // What stands under the name and under the time of day.
  line: tvSize(18),
  // How the video plays, beside the picture's chips.
  way: tvSize(16),
} as const

export const useDpadChromeStyles = pictureStyles((colours) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colours.ground },
    stripScrim: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colours.ground,
      opacity: STRIP_SCRIM_OPACITY,
    },
    // What gives way to the film strip: still there, so nothing moves and the remote keeps its place.
    unseen: { opacity: 0 },
    frame: {
      flex: 1,
      justifyContent: 'space-between',
      paddingTop: FRAME_EDGES.top,
      paddingHorizontal: FRAME_EDGES.side,
      paddingBottom: FRAME_EDGES.foot,
    },
    top: { flexDirection: 'row', justifyContent: 'space-between', gap: BAR_GAP },
    // Shrinks before the corner does.
    art: { flexShrink: 1 },
    show: {
      color: colours.text,
      fontSize: TV_SIZES.textXl,
      lineHeight: TV_SIZES.textXl * LINE_RATIO,
    },
    /**
     * Never squeezed by the title art beside it, which shrinks instead, and as wide as the clock
     * needs: the time is always whole on one line.
     */
    corner: { flexShrink: 0, alignItems: 'flex-end' },
    clock: {
      flexShrink: 0,
      color: colours.text,
      fontSize: TEXT_SIZES.name,
      lineHeight: TEXT_SIZES.name * LINE_RATIO,
      fontVariant: ['tabular-nums'],
    },
    // A quiet line under a larger one: when the video ends, and the episode's season and number.
    under: {
      color: colours.muted,
      fontSize: TEXT_SIZES.line,
      lineHeight: TEXT_SIZES.line * LINE_RATIO,
      fontVariant: ['tabular-nums'],
    },
    facts: { paddingTop: TV_SIZES.space1 },
    way: {
      paddingHorizontal: TV_SIZES.space1,
      borderRadius: TV_SIZES.radiusSm,
      backgroundColor: colours.quiet,
    },
    wayText: {
      color: colours.text,
      fontSize: TEXT_SIZES.way,
      lineHeight: TEXT_SIZES.way * LINE_RATIO,
    },
    bottom: { gap: TV_SIZES.space0 },
    timeline: { flexDirection: 'row', alignItems: 'center', gap: TV_SIZES.space1 },
    time: {
      color: colours.text,
      fontSize: TEXT_SIZES.time,
      lineHeight: TEXT_SIZES.time * LINE_RATIO,
      fontVariant: ['tabular-nums'],
    },
    /**
     * Room at each end for the thumb, which is centred on the line's end and would otherwise sit
     * over the time beside it.
     */
    scrubberSlot: { flex: 1, paddingHorizontal: THUMB / 2 },
    scrubber: { height: LINE_ROW, justifyContent: 'center' },
    line: {
      height: TV_SIZES.space0,
      borderRadius: TV_SIZES.radiusPill,
      backgroundColor: colours.track,
      overflow: 'hidden',
    },
    lineFocused: { height: TV_SIZES.space1 },
    played: { height: '100%', backgroundColor: colours.played },
    // The chapter playing, a shade over the track, so its length reads at a glance.
    chapterSpan: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      backgroundColor: colours.text,
      opacity: CHAPTER_SPAN_OPACITY,
    },
    // A slim cut in the line where a chapter begins, in the stage's dark.
    chapterNotch: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: CHAPTER_NOTCH,
      marginLeft: -CHAPTER_NOTCH / 2,
      backgroundColor: colours.ground,
    },
    // A point of no width on the line where the video stands, which the thumb and its time hang from.
    thumbSpot: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    thumb: {
      width: THUMB,
      height: THUMB,
      borderRadius: THUMB,
      backgroundColor: colours.text,
    },
    timeSlot: { position: 'absolute', bottom: '100%', width: TIME_SLOT, alignItems: 'center' },
    // The time over the thumb, light as a button the remote is on.
    timeTag: {
      paddingHorizontal: tvSize(10),
      paddingVertical: TV_SIZES.space0,
      borderRadius: TV_SIZES.radiusSm,
      backgroundColor: colours.text,
    },
    timeTagText: {
      color: CHIP_COLOURS.ink,
      fontSize: TEXT_SIZES.time,
      lineHeight: TEXT_SIZES.time * LINE_RATIO,
      fontVariant: ['tabular-nums'],
    },
    /**
     * What plays at the left, the transport in the middle and the settings at the right. The two
     * sides are as wide as each other, so Play stands in the middle of the screen whatever they say.
     */
    bar: { flexDirection: 'row', alignItems: 'center', gap: BAR_GAP },
    naming: { flex: 1 },
    name: {
      color: colours.text,
      fontSize: TEXT_SIZES.name,
      lineHeight: TEXT_SIZES.name * LINE_RATIO,
    },
    transport: { flexDirection: 'row', alignItems: 'center', gap: tvSize(6) },
    // Next's room where nothing is next, so Play stays in the middle.
    noNext: { width: ROUND_SIZE },
    settings: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: TV_SIZES.space0,
    },
    captionSlot: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingHorizontal: TV_GUTTER,
    },
    noticeSlot: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    notice: {
      maxWidth: TV_SIZES.measure,
      color: colours.text,
      fontSize: TV_SIZES.textLg,
      textAlign: 'center',
    },
  }),
)
