import { USER_RATING_RANGE, steppedUserRating } from '@raven/core'
import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, TVFocusGuideView, View } from 'react-native'

import { VEGA_COPY } from '@/copy'
import { NUDGES, type Nudge, sheetStartOf } from '@/item/ratingSheet'
import { useHeldNudge } from '@/item/useHeldNudge'
import { useBackPress } from '@/navigation/useBackPress'
import { COLOURS, FONT_SIZES, RADII, SHEET, SPACE } from '@/theme/tokens'

const { ratingSheet: COPY } = VEGA_COPY

type SheetButtonProps = { label: string; onPress: () => void; isPrimary?: boolean }

// One of the sheet's two buttons: Save in Raven's red, and either on the light fill while it has the focus.
const SheetButton = ({ label, onPress, isPrimary = false }: SheetButtonProps) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    style={({ focused }) => [styles.button, isPrimary && styles.primary, focused && styles.lit]}
  >
    {({ focused }) => <Text style={[styles.buttonLabel, focused && styles.litInk]}>{label}</Text>}
  </Pressable>
)

type StepMarkProps = { sign: string; isLit: boolean; isRinged: boolean }

// The minus or the plus beside the number: ringed while the number has the focus, lit by the last press its way.
const StepMark = ({ sign, isLit, isRinged }: StepMarkProps) => (
  <View style={[styles.step, isRinged && styles.ringed, isLit && styles.lit]}>
    <Text style={[styles.stepSign, isLit && styles.litInk]}>{sign}</Text>
  </View>
)

type RatingSheetProps = {
  // The viewer's rating as the sheet opens; null with none yet.
  rating: number | null
  // Save's or Remove's answer for the server: a rating from 0 to 100, or null to take it back.
  onChoose: (rating: number | null) => void
  // Back, which closes the sheet and saves nothing.
  onClose: () => void
}

/**
 * The sheet Your rating opens, over the dimmed page: the number out of 100 between a minus and a
 * plus, a bar filled to it, Save rating and Remove rating. It opens with the focus on the
 * number, where Left and Right change it by one, a held key moves it faster, and Select saves
 * it. The focus stays inside the sheet, and Back closes it without saving.
 */
export const RatingSheet = ({ rating, onChoose, onClose }: RatingSheetProps) => {
  const [value, setValue] = useState(() => sheetStartOf(rating))
  const [isStepping, setIsStepping] = useState(false)
  const [nudged, setNudged] = useState<Nudge | null>(null)
  const stepper = useRef<View>(null)

  const nudge = (by: Nudge) => {
    setNudged(by)
    setValue((current) => steppedUserRating({ rating: current, by }))
  }

  // Left and Right move between Save and Remove once the focus is on them.
  const stopHold = useHeldNudge({ isListening: isStepping, onNudge: nudge })
  useBackPress({ isActive: true, onBack: onClose })

  useEffect(() => {
    // The sheet mounts after its screen did, so it asks for the focus itself.
    stepper.current?.requestTVFocus()
  }, [])

  return (
    <View style={styles.scrim}>
      <TVFocusGuideView style={styles.sheet} trapFocusUp trapFocusDown trapFocusLeft trapFocusRight>
        <Text style={styles.caption}>{COPY.caption}</Text>
        <Pressable
          ref={stepper}
          hasTVPreferredFocus
          onPress={() => onChoose(value)}
          onFocus={() => setIsStepping(true)}
          onBlur={() => {
            stopHold()
            setIsStepping(false)
          }}
          accessibilityRole="adjustable"
          accessibilityLabel={COPY.stepperSaid(value)}
          accessibilityValue={{ ...USER_RATING_RANGE, now: value }}
          style={styles.stepper}
        >
          <StepMark
            sign={COPY.minus}
            isRinged={isStepping}
            isLit={isStepping && nudged === NUDGES.lower}
          />
          <View style={styles.number}>
            <Text style={styles.value}>{value}</Text>
            <Text style={styles.scale}>{COPY.scale}</Text>
          </View>
          <StepMark
            sign={COPY.plus}
            isRinged={isStepping}
            isLit={isStepping && nudged === NUDGES.higher}
          />
        </Pressable>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${value}%` }]} />
        </View>
        <View style={styles.buttons}>
          <SheetButton label={COPY.save} onPress={() => onChoose(value)} isPrimary />
          {rating !== null && <SheetButton label={COPY.remove} onPress={() => onChoose(null)} />}
        </View>
        <Text style={styles.hint}>{COPY.hint}</Text>
      </TVFocusGuideView>
    </View>
  )
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLOURS.scrim,
  },
  sheet: {
    width: SHEET.width,
    padding: SPACE.edge,
    gap: SPACE.large,
    alignItems: 'center',
    borderRadius: RADII.panel,
    borderWidth: 1,
    borderColor: COLOURS.line,
    backgroundColor: COLOURS.canopy,
  },
  caption: {
    color: COLOURS.bark,
    fontSize: FONT_SIZES.body,
    fontWeight: 'bold',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: SPACE.large },
  step: {
    width: SHEET.stepper,
    height: SHEET.stepper,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.pill,
    borderWidth: 3,
    borderColor: 'transparent',
    backgroundColor: COLOURS.moss,
  },
  ringed: { borderColor: COLOURS.bark },
  stepSign: { color: COLOURS.bark, fontSize: FONT_SIZES.title },
  number: { flexDirection: 'row', alignItems: 'baseline', gap: SPACE.small },
  value: { color: COLOURS.bark, fontSize: FONT_SIZES.display, fontWeight: 'bold' },
  scale: { color: COLOURS.lichen, fontSize: FONT_SIZES.title },
  track: {
    alignSelf: 'stretch',
    height: SHEET.bar,
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.track,
    overflow: 'hidden',
  },
  fill: { height: SHEET.bar, borderRadius: RADII.pill, backgroundColor: COLOURS.leafBright },
  buttons: { flexDirection: 'row', gap: SPACE.medium },
  button: {
    paddingVertical: SPACE.medium,
    paddingHorizontal: SPACE.large,
    borderRadius: RADII.panel,
    backgroundColor: COLOURS.moss,
  },
  primary: { backgroundColor: COLOURS.leaf },
  buttonLabel: { color: COLOURS.onLeaf, fontSize: FONT_SIZES.body, fontWeight: 'bold' },
  lit: { backgroundColor: COLOURS.bark },
  litInk: { color: COLOURS.night },
  hint: { color: COLOURS.lichen, fontSize: FONT_SIZES.body, textAlign: 'center' },
})
