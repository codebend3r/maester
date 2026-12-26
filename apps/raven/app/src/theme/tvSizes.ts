import { Dimensions } from 'react-native'

import { DEVICE_INPUT } from '@/platform/devicePlatform'
import { INPUT_KINDS } from '@/platform/platform'
import { SIZES, type Sizes } from '@/theme/appTheme'
import { tvScaleOf } from '@raven/native/headless'

/**
 * The TV layouts' scale on this device: 1 on Apple TV, a half on a 1080p Android TV, 1 under
 * the thumb, whose layouts never read it. A TV's window keeps its size, so it is read once.
 */
const TV_SCALE = DEVICE_INPUT === INPUT_KINDS.focus ? tvScaleOf(Dimensions.get('window')) : 1

// `points`, a length drawn for a 1920 point TV, on this one.
export const tvSize = (points: number): number => points * TV_SCALE

/**
 * A TV is read from the sofa, so its type is drawn larger than the shared scale's: the same
 * scale, taken up by this much, and the controls that hold the type grow with it.
 */
const TV_TYPE_BOOST = 1.45

// The shared scale's lengths as the TV layouts draw them, sized to the screen.
export const TV_SIZES = {
  space0: tvSize(SIZES.space0),
  space1: tvSize(SIZES.space1),
  space2: tvSize(SIZES.space2),
  space3: tvSize(SIZES.space3),
  space4: tvSize(SIZES.space4),
  space5: tvSize(SIZES.space5),
  space6: tvSize(SIZES.space6),
  space8: tvSize(SIZES.space8),
  radiusSm: tvSize(SIZES.radiusSm),
  radius: tvSize(SIZES.radius),
  radiusLg: tvSize(SIZES.radiusLg),
  radiusPill: tvSize(SIZES.radiusPill),
  text3xs: tvSize(SIZES.text3xs * TV_TYPE_BOOST),
  text2xs: tvSize(SIZES.text2xs * TV_TYPE_BOOST),
  textXs: tvSize(SIZES.textXs * TV_TYPE_BOOST),
  textSm: tvSize(SIZES.textSm * TV_TYPE_BOOST),
  text: tvSize(SIZES.text * TV_TYPE_BOOST),
  textLg: tvSize(SIZES.textLg * TV_TYPE_BOOST),
  textXl: tvSize(SIZES.textXl * TV_TYPE_BOOST),
  measure: tvSize(SIZES.measure),
  fieldHeight: tvSize(SIZES.fieldHeight * TV_TYPE_BOOST),
  controlLarge: tvSize(SIZES.controlLarge * TV_TYPE_BOOST),
  cover: tvSize(SIZES.cover),
  tabRule: tvSize(SIZES.tabRule),
  focusRing: tvSize(SIZES.focusRing),
  tvFocusRing: tvSize(SIZES.tvFocusRing),
} as const satisfies Sizes

// The title-safe margin every TV layout keeps from the screen's sides.
export const TV_GUTTER = TV_SIZES.space8
