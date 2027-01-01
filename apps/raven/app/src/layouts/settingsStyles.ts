import { StyleSheet } from 'react-native'

import { SETTINGS_TONES } from '@/layouts/settingsKit'
import { LINE_RATIO } from '@/layouts/textHeights'
import { OPACITIES, type Palette, SIZES } from '@/theme/appTheme'
import { BODY_FONT, CODE_FONT } from '@/theme/fonts'
import { translucent } from '@/theme/translucent'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'

// How faint the hairline between a card's rows is, beside the line a field is edged with.
const HAIRLINE_ALPHA = 0.45

// How much of a card's own corner its avatar's letter fills.
const INITIAL_SHARE = 0.38

// How a tag's edge stands against its words.
const TAG_ALPHA = 0.5

// What Settings is drawn at on one kind of screen, in points.
type SettingsScale = {
  label: number
  hint: number
  heading: number
  scope: number
  value: number
  code: number
  button: number
  // A row's padding along its line and across it, and how tall it stands at the least.
  rowX: number
  rowY: number
  rowMin: number
  rowGap: number
  wordsGap: number
  radius: number
  // Between a group's heading, its card and its note, and how far the two lines stand in from the card's edge.
  groupGap: number
  inset: number
  avatar: number
  name: number
  detail: number
  control: number
}

// A phone's rows, read at arm's length.
export const PHONE_SCALE = {
  label: 16,
  hint: 14,
  heading: 15,
  scope: 13,
  value: 16,
  code: 13,
  button: 14,
  rowX: 16,
  rowY: 11,
  rowMin: 52,
  rowGap: 16,
  wordsGap: 2,
  radius: SIZES.radiusLg,
  groupGap: 9,
  inset: 4,
  avatar: 64,
  name: 22,
  detail: 14,
  control: 40,
} as const satisfies SettingsScale

// A tablet's, a shade smaller over wider rows.
export const TABLET_SCALE = {
  ...PHONE_SCALE,
  label: 15,
  hint: 13.5,
  value: 15,
  rowX: 18,
  rowY: 12,
  rowMin: 56,
  rowGap: 24,
} as const satisfies SettingsScale

// A TV's, read from the sofa.
export const TV_SCALE = {
  label: tvSize(28),
  hint: tvSize(22),
  heading: tvSize(27),
  scope: tvSize(20),
  value: tvSize(26),
  code: tvSize(23),
  button: tvSize(24),
  rowX: tvSize(28),
  rowY: tvSize(18),
  rowMin: tvSize(92),
  rowGap: tvSize(32),
  wordsGap: tvSize(4),
  radius: tvSize(16),
  groupGap: tvSize(14),
  inset: tvSize(28),
  avatar: tvSize(112),
  name: tvSize(36),
  detail: tvSize(24),
  control: TV_SIZES.controlLarge,
} as const satisfies SettingsScale

type SettingsStylesForProps = { scale: SettingsScale; colours: Palette }

/**
 * What every layout's Settings wears at its own scale: a group's heading line over one rounded
 * card, its rows ruled off by hairlines, and the note under it. Each row draws the hairline on
 * its own top edge and lies over the row before it by as much, so the first one's is clipped by
 * the card and a row that comes or goes never leaves a line behind.
 */
export const settingsStylesFor = ({ scale, colours }: SettingsStylesForProps) =>
  StyleSheet.create({
    group: { gap: scale.groupGap },
    headingLine: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: scale.rowGap,
      paddingHorizontal: scale.inset,
    },
    heading: { flexShrink: 1, color: colours.text, fontSize: scale.heading, fontWeight: '600' },
    scope: { flexDirection: 'row', alignItems: 'center', gap: scale.scope / 2 },
    scopeName: { color: colours.muted, fontSize: scale.scope },
    card: { overflow: 'hidden', borderRadius: scale.radius, backgroundColor: colours.raised },
    note: {
      paddingHorizontal: scale.inset,
      color: colours.muted,
      fontSize: scale.hint,
      lineHeight: scale.hint * 1.45,
    },
    edge: {
      marginTop: -StyleSheet.hairlineWidth,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: translucent({ colour: colours.line, alpha: HAIRLINE_ALPHA }),
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: scale.rowGap,
      minHeight: scale.rowMin,
      paddingHorizontal: scale.rowX,
      paddingVertical: scale.rowY,
    },
    // A row whose control stands under its words rather than beside them.
    stacked: { flexDirection: 'column', alignItems: 'stretch', gap: scale.wordsGap },
    line: { flexDirection: 'row', alignItems: 'center', gap: scale.rowGap },
    words: { flexShrink: 1, flexGrow: 1, flexBasis: 0, gap: scale.wordsGap },
    label: { color: colours.text, fontSize: scale.label, fontWeight: '500' },
    hint: { color: colours.muted, fontSize: scale.hint, lineHeight: scale.hint * 1.4 },
    alert: { color: colours.error, fontSize: scale.hint, lineHeight: scale.hint * 1.4 },
    end: { flexDirection: 'row', alignItems: 'center', gap: scale.hint / 2, maxWidth: '60%' },
    value: { flexShrink: 1, color: colours.soft, fontSize: scale.value, textAlign: 'right' },
    mutedValue: { color: colours.muted, fontSize: scale.hint },
    code: { fontFamily: CODE_FONT, fontSize: scale.code },
    dot: {
      width: scale.label * 0.75,
      height: scale.label * 0.75,
      borderRadius: SIZES.radiusPill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colours.line,
    },
    tag: {
      paddingHorizontal: scale.scope * 0.75,
      paddingVertical: scale.wordsGap,
      borderRadius: SIZES.radiusPill,
      borderWidth: 1,
      borderColor: translucent({ colour: colours.good, alpha: TAG_ALPHA }),
    },
    tagName: { color: colours.good, fontSize: scale.scope, fontWeight: '600' },
    button: {
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: scale.control,
      paddingHorizontal: scale.button,
      borderRadius: SIZES.radius,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    buttonText: { fontSize: scale.button, fontWeight: '600' },
    field: {
      flexGrow: 1,
      flexShrink: 1,
      minHeight: SIZES.fieldHeight,
      paddingHorizontal: SIZES.space2,
      paddingVertical: 0,
      borderRadius: SIZES.radius,
      borderWidth: 1,
      borderColor: translucent({ colour: colours.line, alpha: HAIRLINE_ALPHA }),
      backgroundColor: colours.deep,
      color: colours.text,
      fontFamily: BODY_FONT,
      fontSize: scale.label,
    },
    avatar: { width: scale.avatar, height: scale.avatar, borderRadius: scale.avatar / 2 },
    initialPlate: {
      alignItems: 'center',
      justifyContent: 'center',
      width: scale.avatar,
      height: scale.avatar,
      borderRadius: scale.avatar / 2,
      backgroundColor: colours.quiet,
    },
    initial: { color: colours.text, fontSize: scale.avatar * INITIAL_SHARE, fontWeight: '600' },
    name: { color: colours.text, fontSize: scale.name, lineHeight: scale.name * LINE_RATIO },
    detail: { color: colours.muted, fontSize: scale.detail },
    off: { opacity: OPACITIES.disabled },
    pressed: { opacity: OPACITIES.pressed },
  })

export type SettingsStyles = ReturnType<typeof settingsStylesFor>

// Each tone's fill, edge and words on a row's button.
export const settingsTonesFor = (colours: Palette) =>
  ({
    [SETTINGS_TONES.plain]: StyleSheet.create({
      button: { backgroundColor: colours.quiet },
      text: { color: colours.text },
    }),
    [SETTINGS_TONES.primary]: StyleSheet.create({
      button: { backgroundColor: colours.accent },
      text: { color: colours.onAccent },
    }),
    [SETTINGS_TONES.danger]: StyleSheet.create({
      button: { borderColor: translucent({ colour: colours.error, alpha: 0.6 }) },
      text: { color: colours.text },
    }),
  }) as const
