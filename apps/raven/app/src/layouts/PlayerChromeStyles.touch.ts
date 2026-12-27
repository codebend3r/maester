import { type ScaledSize, StyleSheet } from 'react-native'

import type { PlayerShades } from '@/layouts/PlayerShade'
import { isUprightShape } from '@/player/pictureSize'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { pictureStyles } from '@/theme/useTheme'

// The touch chrome's styles, dark in every theme as the web player's.

// How dark the ground is laid over the picture under the controls held sideways, where they cover most of it.
const SCRIM_OPACITY = 0.45

// Held upright the controls keep to the two ends, so the dark does too and the picture between stays clear.
export const UPRIGHT_SHADES = {
  top: {
    height: 190,
    stops: [
      { offset: 0, opacity: 0.72 },
      { offset: 1, opacity: 0 },
    ],
  },
  foot: {
    height: 380,
    stops: [
      { offset: 0, opacity: 0 },
      { offset: 0.62, opacity: 0.72 },
      { offset: 1, opacity: 0.86 },
    ],
  },
} as const satisfies PlayerShades

// Play or Pause held upright: the one solid button, larger than those beside it.
const SOLID_SIZE = SIZES.space6 + SIZES.space3

// The widest the upright rows spread, so an iPad's buttons stay together in its middle.
const SPREAD_WIDTH = SIZES.controlLarge * 8

// The web's icon sizes: its transport, its play and its glass pills.
export const ICON_SIZES = { transport: 24, play: 28, pill: 20, skip: 32 } as const

/**
 * The scrubber's height under the thumb: half as tall again as a field, so a finger that lands
 * a little above or below the thin line it draws still takes it.
 */
const SCRUBBER_HEIGHT = SIZES.fieldHeight * 1.5

/**
 * How far past its own edges the scrubber still takes a finger: up over the picture, down to
 * the buttons and out to the screen's edges, where a drag reads as the line's nearest end.
 */
export const SCRUBBER_REACH = {
  top: SIZES.space4,
  bottom: SIZES.space1,
  left: SIZES.space3,
  right: SIZES.space3,
} as const

// The vertical volume slider's track: a field wide, six fields tall, standing over its speaker.
const VOLUME_TRACK = { width: SIZES.fieldHeight, height: SIZES.fieldHeight * 6 } as const

// The ring round Repeat, just outside its button, whose lit face is the ring's own colour.
export const REPEAT_RING = { size: SIZES.controlLarge + SIZES.space0 * 2, line: 2 } as const

// How tall the title art in the corner stands.
export const LOGO_HEIGHT = SIZES.space6 * 1.5

// How many lines a title set in type wraps to, held either way, before it ends in an ellipsis.
export const TITLE_LINES = 2

type WindowSize = Pick<ScaledSize, 'width' | 'height'>

type ChromeLayout = {
  // The widest the title's art may run; its name in type takes the row's room.
  titleWidth: number
  /**
   * Whether it is the vertical player's: the corner's time of day smaller, the picture clear
   * between two shades, Play solid, and the transport and the tools each spread along a row.
   */
  isUpright: boolean
}

// How much of the window's width the title's art may take, held each way.
const TITLE_SHARES = { sideways: 0.4, upright: 0.45 } as const

// Where the tools stand: beside the transport, or on a row of their own under it.
export const BAR_LAYOUTS = { beside: 'beside', stacked: 'stacked' } as const

export type BarLayout = (typeof BAR_LAYOUTS)[keyof typeof BAR_LAYOUTS]

// How wide a run of round buttons stands.
export const runWidthOf = (count: number): number =>
  count * SIZES.controlLarge + (count - 1) * SIZES.space1

type BarLayoutOfProps = Pick<ChromeLayout, 'isUpright'> & {
  // The width the controls have, inside the safe area.
  room: number
  // How many round buttons the transport and the tools hold.
  transportCount: number
  toolCount: number
}

/**
 * How the bar lays out: stacked held upright, and sideways too on a phone too narrow for the
 * transport and the tools on one row, with the bar's gap to either side of the transport.
 */
export const barLayoutOf = ({
  isUpright,
  room,
  transportCount,
  toolCount,
}: BarLayoutOfProps): BarLayout => {
  const width = runWidthOf(transportCount) + runWidthOf(toolCount) + SIZES.space2 * 2
  return isUpright || width > room ? BAR_LAYOUTS.stacked : BAR_LAYOUTS.beside
}

/**
 * The layout for a window: upright when it stands taller than it is wide. The corner stays at
 * the top right either way, whole, and the title between Back and it takes what is left.
 */
export const chromeLayoutOf = (window: WindowSize): ChromeLayout => {
  const isUpright = isUprightShape(window)
  const share = isUpright ? TITLE_SHARES.upright : TITLE_SHARES.sideways
  return { isUpright, titleWidth: window.width * share }
}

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
    // Between Back and the corner, its art centred on the button's height until the art stands taller.
    logoSlot: {
      flex: 1,
      minWidth: 0,
      minHeight: SIZES.controlLarge,
      justifyContent: 'center',
    },
    logo: { gap: SIZES.space1 },
    // At the right edge, never squeezed by the title, which shrinks instead.
    cornerSlot: { flexShrink: 0, alignItems: 'flex-end' },
    corner: { flexShrink: 0, alignItems: 'flex-end', gap: SIZES.space1 },
    foot: { gap: SIZES.space2 },
    // The time of day over any picture, so a shadow keeps it readable unfaded.
    clock: {
      color: colours.text,
      fontSize: SIZES.textXl,
      fontVariant: ['tabular-nums'],
      textShadowColor: colours.ground,
      textShadowRadius: SIZES.space2,
    },
    // The time of day held upright, smaller so the title keeps some of the row.
    smallClock: { fontSize: SIZES.textLg },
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
    // The time at the line's start and the length at its end, over it, so the line keeps the whole width.
    times: { flexDirection: 'row', justifyContent: 'space-between' },
    // The transport in the middle, as the TV's: two equal sides, the tools on the right one.
    bar: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space2 },
    // Upright, or with no room beside it, the tools take a row of their own under the transport, both centred.
    stackedBar: { alignItems: 'center', gap: SIZES.space2 },
    side: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
    run: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SIZES.space1,
    },
    // Held upright a row's buttons stand evenly along the screen's width.
    spread: { width: '100%', maxWidth: SPREAD_WIDTH, justifyContent: 'space-between' },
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
    volumeLine: {
      width: SIZES.space1,
      height: '100%',
      borderRadius: SIZES.space1,
      backgroundColor: colours.track,
      overflow: 'hidden',
      justifyContent: 'flex-end',
    },
    volumeFilled: { width: '100%', backgroundColor: colours.played },
    volumeThumb: {
      position: 'absolute',
      width: SIZES.space4,
      height: SIZES.space4,
      marginBottom: -SIZES.space4 / 2,
      borderRadius: SIZES.space4,
      backgroundColor: colours.text,
    },
    time: { color: colours.text, fontSize: SIZES.textSm, fontVariant: ['tabular-nums'] },
    uprightTime: { fontSize: SIZES.text },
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
    solid: {
      width: SOLID_SIZE,
      height: SOLID_SIZE,
      borderRadius: SOLID_SIZE,
      backgroundColor: colours.text,
    },
    // The web's pills and back: dark glass, the same in every theme.
    glass: { backgroundColor: colours.quiet },
    // What a button names is on: the web's lit pill, the picture's text for its face.
    lit: { backgroundColor: colours.text },
    repeatRing: { position: 'absolute', top: -SIZES.space0, left: -SIZES.space0 },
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
