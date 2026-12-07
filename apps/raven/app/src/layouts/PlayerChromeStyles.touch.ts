import { type ScaledSize, StyleSheet } from 'react-native'

import { OPACITIES, SIZES } from '@/theme/appTheme'
import { pictureStyles } from '@/theme/useTheme'

// The touch chrome's styles, dark in every theme as the web player's.

// How dark the ground is laid over the picture under the controls.
const SCRIM_OPACITY = 0.45

// The web's icon sizes: its transport, its play and its glass pills.
export const ICON_SIZES = { transport: 24, play: 28, pill: 20, skip: 32 } as const

/**
 * The scrubber's height under the thumb: half as tall again as a field, so a finger that lands
 * a little above or below the thin line it draws still takes it.
 */
const SCRUBBER_HEIGHT = SIZES.fieldHeight * 1.5

/**
 * How far past its own edges the scrubber still takes a finger: up over the picture, down to
 * the buttons and out to the times at either end, where a drag reads as the line's nearest end.
 */
export const SCRUBBER_REACH = {
  top: SIZES.space4,
  bottom: SIZES.space1,
  left: SIZES.space3,
  right: SIZES.space3,
} as const

// The vertical volume slider's track: a field wide, six fields tall, standing over its speaker.
const VOLUME_TRACK = { width: SIZES.fieldHeight, height: SIZES.fieldHeight * 6 } as const

// How tall the title art in the corner stands.
export const LOGO_HEIGHT = SIZES.space6 * 1.5

// What the top row keeps for all but the title when it has the row: the frame's sides, Back and the gap after it.
const BESIDE_TITLE = SIZES.space4 * 2 + SIZES.controlLarge + SIZES.space3

const CHROME_ORIENTATIONS = { landscape: 'landscape', portrait: 'portrait' } as const

type ChromeOrientation = (typeof CHROME_ORIENTATIONS)[keyof typeof CHROME_ORIENTATIONS]

type WindowSize = Pick<ScaledSize, 'width' | 'height'>

type ChromeLayout = {
  // How many lines a title set in type wraps to before it is cut short.
  titleLines: number
  // The widest the title may run in a window this wide.
  titleWidthOf: (width: number) => number
  // Whether the corner's facts leave the top row for the foot, set small, so the title has the row.
  isCornerAtFoot: boolean
}

/**
 * How the chrome lays out held each way: sideways the title takes two fifths of the width beside
 * the corner; upright the corner goes to the foot and the title runs the row, wrapping further.
 */
const CHROME_LAYOUTS = {
  [CHROME_ORIENTATIONS.landscape]: {
    titleLines: 2,
    titleWidthOf: (width) => width * 0.4,
    isCornerAtFoot: false,
  },
  [CHROME_ORIENTATIONS.portrait]: {
    titleLines: 4,
    titleWidthOf: (width) => width - BESIDE_TITLE,
    isCornerAtFoot: true,
  },
} as const satisfies Record<ChromeOrientation, ChromeLayout>

// The layout for a window: upright when it stands taller than it is wide.
export const chromeLayoutOf = ({ width, height }: WindowSize): ChromeLayout =>
  CHROME_LAYOUTS[height > width ? CHROME_ORIENTATIONS.portrait : CHROME_ORIENTATIONS.landscape]

export const useTouchChromeStyles = pictureStyles((colours) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colours.ground },
    scrim: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colours.ground,
      opacity: SCRIM_OPACITY,
    },
    frame: { flex: 1, justifyContent: 'space-between' },
    top: { flexDirection: 'row', alignItems: 'flex-start', gap: SIZES.space3 },
    // Beside Back, its art centred on the button's height until the art stands taller.
    logoSlot: { flexShrink: 1, minHeight: SIZES.controlLarge, justifyContent: 'center' },
    // The title with the row to itself, the corner having gone to the foot.
    rowLogoSlot: { flex: 1 },
    logo: { gap: SIZES.space1 },
    // Pushed to the right edge, never squeezed by the title, which shrinks instead.
    cornerSlot: { flex: 1, alignItems: 'flex-end' },
    corner: { flexShrink: 0, alignItems: 'flex-end', gap: SIZES.space1 },
    // The controls along the foot, and the corner's facts under them when they sit there.
    foot: { gap: SIZES.space2 },
    // The corner at the foot's right, under the controls.
    footCorner: { alignSelf: 'flex-end' },
    // The time of day over any picture, so a shadow keeps it readable unfaded.
    clock: {
      color: colours.text,
      fontSize: SIZES.textXl,
      fontVariant: ['tabular-nums'],
      textShadowColor: colours.ground,
      textShadowRadius: SIZES.space2,
    },
    // The time of day in small text, where the corner sits at the foot.
    smallClock: { fontSize: SIZES.textSm },
    // Direct play, Remux or Transcode, on the player's glass.
    wayChip: {
      paddingHorizontal: SIZES.space2,
      paddingVertical: SIZES.space0,
      borderRadius: SIZES.radiusSm,
      backgroundColor: colours.quiet,
    },
    wayText: { color: colours.text, fontSize: SIZES.textXs, fontWeight: 'bold' },
    // The name where there is no art, over any picture, so a shadow keeps it readable unfaded.
    title: {
      color: colours.text,
      fontSize: SIZES.textLg,
      fontWeight: '600',
      textShadowColor: colours.ground,
      textShadowRadius: SIZES.space2,
    },
    place: {
      color: colours.text,
      fontSize: SIZES.textSm,
      textShadowColor: colours.ground,
      textShadowRadius: SIZES.space2,
    },
    bottom: { gap: SIZES.space1 },
    timeline: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space3 },
    bar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SIZES.space2,
    },
    run: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space1 },
    skipIcon: {
      width: ICON_SIZES.skip,
      height: ICON_SIZES.skip,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // The circle's centre sits a little below the icon's, so the seconds do too.
    skipSeconds: {
      position: 'absolute',
      color: colours.text,
      fontSize: SIZES.textXs,
      fontWeight: 'bold',
      marginTop: SIZES.space0,
    },
    // The speaker's slot: one control wide, so the slider over it never lies over a neighbour.
    volumeSlot: {
      width: SIZES.controlLarge,
      height: SIZES.controlLarge,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // The slider's glass plate, standing over the speaker with a gap between them.
    volumePlate: {
      position: 'absolute',
      bottom: SIZES.controlLarge + SIZES.space2,
      padding: SIZES.space2,
      borderRadius: SIZES.space3,
      backgroundColor: colours.quiet,
    },
    volumeSlider: { ...VOLUME_TRACK, alignItems: 'center', justifyContent: 'flex-end' },
    upright: {
      width: SIZES.space1,
      height: '100%',
      borderRadius: SIZES.space1,
      backgroundColor: colours.track,
      overflow: 'hidden',
      justifyContent: 'flex-end',
    },
    filled: { width: '100%', backgroundColor: colours.played },
    uprightThumb: {
      position: 'absolute',
      width: SIZES.space4,
      height: SIZES.space4,
      marginBottom: -SIZES.space4 / 2,
      borderRadius: SIZES.space4,
      backgroundColor: colours.text,
    },
    time: { color: colours.text, fontSize: SIZES.textSm, fontVariant: ['tabular-nums'] },
    scrubberSlot: { flex: 1 },
    scrubber: { height: SCRUBBER_HEIGHT, justifyContent: 'center' },
    line: {
      height: SIZES.space1,
      borderRadius: SIZES.space1,
      backgroundColor: colours.track,
      overflow: 'hidden',
    },
    played: { height: '100%', backgroundColor: colours.played },
    thumb: {
      position: 'absolute',
      width: SIZES.space4,
      height: SIZES.space4,
      marginLeft: -SIZES.space4 / 2,
      borderRadius: SIZES.space4,
      backgroundColor: colours.text,
    },
    round: {
      width: SIZES.controlLarge,
      height: SIZES.controlLarge,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: SIZES.controlLarge,
    },
    // The web's pills and back: dark glass, the same in every theme.
    glass: { backgroundColor: colours.quiet },
    // Skip intro stands at the right over the time, as the web player's does.
    introSlot: { alignItems: 'flex-end' },
    intro: {
      minHeight: SIZES.controlLarge,
      justifyContent: 'center',
      paddingHorizontal: SIZES.space4,
      borderRadius: SIZES.controlLarge,
      backgroundColor: colours.quiet,
    },
    introText: { color: colours.text, fontSize: SIZES.textSm, fontWeight: 'bold' },
    pressed: { opacity: OPACITIES.pressed },
    captionSlot: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'flex-end',
      // Clear of the time and the scrubber along the bottom.
      marginBottom: SIZES.controlLarge + SIZES.space4,
    },
    noticeSlot: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    notice: {
      maxWidth: SIZES.measure,
      color: colours.text,
      fontSize: SIZES.text,
      textAlign: 'center',
    },
  }),
)
